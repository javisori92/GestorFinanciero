/**
 * Web Cryptography Engine (AES-GCM 256-bit + PBKDF2 Key Derivation)
 */

/**
 * Main Application Store & UI Manager
 */
class FinanceApp {
  constructor() {
    this.cryptoKey = null;
    this.vaultSalt = null;
    this.fileHandle = null;
    this.saveQueue = Promise.resolve();
    this.loansEngine = new LoanEngine(this);
    this.forecastEngine = new ForecastEngine(this);
    this.ledgerEngine = new LedgerEngine(this);
    this.creditEngine = new CreditEngine(this);
    this.vaultStore = new VaultStore(this);
    this.activeTab = 'home';
    this.selectedMonth = this.monthKeyFromDate(new Date());

    // Active DB Structure
    this.db = {
      transactions: [],
      categories: [],
      loans: [],
      settings: {
        currency: '€',
      },
    };

    this.charts = {};
  }

  init() {
    this.startPlus();
    const hasFSAPI = window.isSecureContext && 'showOpenFilePicker' in window;
    document.getElementById('fs-api-badge').innerText = hasFSAPI
      ? 'Acceso a archivos disponible'
      : 'Modo compatible';
    document.getElementById('settings-fs-status').innerText = hasFSAPI
      ? 'Lectura y escritura de archivos compatibles'
      : 'Importación y exportación mediante archivos';
    this.syncMonthPicker();
    document.addEventListener('click', (event) => {
      const wrap = document.getElementById('global-month-picker-wrap');
      if (wrap && !wrap.contains(event.target)) this.closeMonthPicker();
    });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') this.closeMonthPicker();
    });
    this.updateMonthBadgeDisplay();
    this.applyTheme();
    this.updateLocalVaultButton();
    this.updateStorageStatus();
    this.updateHeaderControlsVisibility();
    // Tras un bloqueo la página se recarga: se avisa del motivo y se empieza a vigilar la inactividad.
    let lockNotice = null;
    try {
      lockNotice = sessionStorage.getItem('apple_vault_lock_notice');
      sessionStorage.removeItem('apple_vault_lock_notice');
    } catch (error) {
      /* sin sessionStorage */
    }
    if (lockNotice)
      this.showToast(
        lockNotice === 'inactivity' ? 'Bóveda bloqueada por inactividad.' : 'Bóveda bloqueada.',
        'info',
      );
    this.startAutoLockWatch();
  }

  updateHeaderControlsVisibility() {
    // El selector de mes se muestra en todas las secciones cuyos datos dependen del mes elegido.
    // La etiqueta del mes y el botón "Nuevo movimiento" siguen siendo solo del Resumen del mes.
    const monthTabs = [
      'calendar',
      'dashboard',
      'categories',
      'category-expenses',
      'analysis',
      'insights',
    ];
    const showMonthPicker = monthTabs.includes(this.activeTab);
    const isDashboard = this.activeTab === 'dashboard';
    const monthBadge = document.getElementById('active-month-badge');
    const monthPicker = document.getElementById('global-month-picker-wrap');
    const quickAddButton = document.getElementById('quick-add-transaction-btn');

    if (monthBadge) monthBadge.style.display = isDashboard ? '' : 'none';
    if (monthPicker) monthPicker.style.display = showMonthPicker ? '' : 'none';
    if (quickAddButton)
      quickAddButton.style.display = ['home', 'calendar', 'accounts', 'dashboard', 'averages'].includes(
        this.activeTab,
      )
        ? ''
        : 'none';
    if (!showMonthPicker) {
      const popover = document.getElementById('month-picker-popover');
      if (popover) popover.hidden = true;
    }
  }

  monthKeyFromDate(date) {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
  }

  localDateInputValue(date = new Date()) {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  }

  updateLocalVaultButton() {
    const button = document.getElementById('open-local-vault-btn');
    if (!button) return;
    const available = Boolean(safeStorageGet('apple_vault_encrypted_v2'));
    button.classList.toggle('hidden', !available);
    button.classList.toggle('flex', available);
  }

  updateStorageStatus() {
    const status = document.getElementById('sidebar-file-status');
    const syncText = document.getElementById('sync-text');
    if (status) {
      const label = this.isVaultUnlocked() ? 'Bóveda desbloqueada' : 'Bóveda bloqueada';
      status.innerHTML = `<span class="w-1.5 h-1.5 rounded-full ${this.isVaultUnlocked() ? 'bg-apple-green' : 'bg-gray-500'}"></span> ${label}`;
    }
    if (syncText && !this.fileHandle) {
      syncText.textContent = safeStorageGet('apple_vault_encrypted_v2')
        ? 'Copia local cifrada'
        : 'Sin guardar';
    }
  }

  applyTheme() {
    const savedTheme = safeStorageGet('apple_vault_theme');
    if (savedTheme !== 'dark') document.documentElement.classList.remove('dark');
    else document.documentElement.classList.add('dark');
    const button = document.getElementById('theme-toggle-btn');
    if (button) {
      const isDark = document.documentElement.classList.contains('dark');
      const icon = document.createElement('i');
      icon.className = `fa-solid ${isDark ? 'fa-sun' : 'fa-moon'} text-xs`;
      button.replaceChildren(icon);
      button.title = isDark ? 'Cambiar al tema claro' : 'Cambiar al tema oscuro';
    }
  }

  toggleTheme() {
    document.documentElement.classList.toggle('dark');
    safeStorageSet(
      'apple_vault_theme',
      document.documentElement.classList.contains('dark') ? 'dark' : 'light',
    );
    this.applyTheme();
    // Los gráficos fijan sus colores al dibujarse: se redibujan para que sigan el tema nuevo.
    if (this.db) this.renderAll();
  }

  // Colores de los textos y ejes de los gráficos según el tema actual (día o noche).
  getChartTheme() {
    const isDark = document.documentElement.classList.contains('dark');
    return {
      isDark,
      text: isDark ? '#F5F5F7' : '#1D1D1F', // importes junto a las barras
      label: isDark ? '#D1D1D6' : '#3A3A3C', // nombres de categorías
      muted: isDark ? '#8E8E93' : '#636366', // ejes y leyendas
      grid: isDark ? 'rgba(255, 255, 255, 0.05)' : 'rgba(60, 60, 67, 0.12)',
    };
  }

  isVaultUnlocked(...args) {
    return this.vaultStore.isVaultUnlocked(...args);
  }

  prepareEncryptionKey(...args) {
    return this.vaultStore.prepareEncryptionKey(...args);
  }

  validateNewPassword(...args) {
    return this.vaultStore.validateNewPassword(...args);
  }

  normalizeVaultData(...args) {
    return this.vaultStore.normalizeVaultData(...args);
  }

  // Toast Notifications
  showToast(message, type = 'info') {
    const container = document.getElementById('toast-container');
    const toast = document.createElement('div');

    let bgColor = 'bg-gray-900 border-white/20 text-white';
    let icon = 'fa-circle-info text-apple-blue';
    if (type === 'success') {
      bgColor = 'bg-gray-900 border-apple-green/40 text-white';
      icon = 'fa-circle-check text-apple-green';
    } else if (type === 'error') {
      bgColor = 'bg-gray-900 border-apple-red/40 text-white';
      icon = 'fa-circle-xmark text-apple-red';
    }

    toast.className = `pointer-events-auto px-4 py-3 rounded-xl border glass-panel shadow-2xl flex items-center gap-3 text-xs ${bgColor}`;
    const iconEl = document.createElement('i');
    iconEl.className = `fa-solid ${icon} text-base`;
    const messageEl = document.createElement('span');
    messageEl.textContent = String(message ?? '');
    toast.append(iconEl, messageEl);

    container.appendChild(toast);
    setTimeout(() => {
      toast.classList.add('opacity-0', 'transition-opacity', 'duration-300');
      setTimeout(() => toast.remove(), 300);
    }, 3000);
  }

  togglePasswordVisibility(inputId, btn) {
    const input = document.getElementById(inputId);
    if (input.type === 'password') {
      input.type = 'text';
      const icon = document.createElement('i');
      icon.className = 'fa-solid fa-eye-slash';
      btn.replaceChildren(icon);
    } else {
      input.type = 'password';
      const icon = document.createElement('i');
      icon.className = 'fa-solid fa-eye';
      btn.replaceChildren(icon);
    }
  }

  /**
   * Unlock Vault / File Handlers
   */
  async unlockVaultWithFile(fileContent, password) {
    try {
      const decryptedData = await CryptoVaultEngine.decrypt(fileContent, password);
      this.db = this.normalizeVaultData(decryptedData);
      this.selectedMonth = this.db.selectedMonth || this.monthKeyFromDate(new Date());
      this.db.selectedMonth = this.selectedMonth;
      this.syncMonthPicker();
      this.updateMonthBadgeDisplay();
      this.fileHandle = null; // Assign a file handle only after successful decryption.
      await this.prepareEncryptionKey(password); // Upgrade older vaults to the current KDF on next save.
      document.getElementById('vault-password-input').value = '';
      password = '';
      document.getElementById('lock-screen').classList.add('hidden');
      document.getElementById('app-container').classList.remove('hidden');
      this.updateStorageStatus();
      this.updateLocalVaultButton();
      this.showToast('Bóveda abierta correctamente', 'success');
      this.renderAll();
      // Keep an encrypted local recovery copy; plaintext is never persisted.
      await this.saveData({ silent: true, skipFile: true });
      return true;
    } catch (err) {
      document.getElementById('vault-password-input').value = '';
      password = '';
      this.cryptoKey = null;
      this.vaultSalt = null;
      this.fileHandle = null;
      this.db = this.getEmptyDefaultDB();
      this.showToast(err.message || 'No se pudo abrir la bóveda.', 'error');
      return false;
    }
  }

  async openVaultFromFile() {
    if (
      safeStorageGet('apple_vault_encrypted_v2') &&
      !this.isVaultUnlocked() &&
      !confirm(
        'Abrir otro archivo reemplazará la copia cifrada local de este navegador por la bóveda que estás importando. Si necesitas conservar ambas, exporta antes una copia independiente. ¿Continuar?',
      )
    )
      return;
    let password = document.getElementById('vault-password-input').value;
    if (!password) {
      this.showToast('Introduce la contraseña de la bóveda.', 'error');
      return;
    }
    try {
      let fileText = '';
      let pendingHandle = null;
      if (window.isSecureContext && 'showOpenFilePicker' in window) {
        [pendingHandle] = await window.showOpenFilePicker({
          types: [
            {
              description: 'Archivo de bóveda cifrada',
              accept: { 'application/json': ['.vault', '.enc', '.json'] },
            },
          ],
          multiple: false,
        });
        fileText = await (await pendingHandle.getFile()).text();
      } else {
        fileText = await new Promise((resolve, reject) => {
          const input = document.createElement('input');
          input.type = 'file';
          input.accept = '.vault,.enc,.json,application/json';
          input.onchange = async () => {
            const file = input.files && input.files[0];
            if (!file) return reject(new Error('No se seleccionó ningún archivo.'));
            try {
              resolve(await file.text());
            } catch (e) {
              reject(e);
            }
          };
          input.click();
        });
      }
      const opened = await this.unlockVaultWithFile(fileText, password);
      password = '';
      if (!opened) return;
      if (
        pendingHandle &&
        confirm(
          '¿Vincular este archivo y actualizarlo con cada cambio? Pulsa Cancelar para trabajar solo con una copia local y conservar intacto el original.',
        )
      ) {
        this.fileHandle = pendingHandle;
        document.getElementById('sync-text').textContent = pendingHandle.name;
        const saved = await this.saveData({ silent: true });
        if (!saved)
          this.showToast(
            'Bóveda abierta, pero no se pudo actualizar el archivo. Conserva la copia local cifrada.',
            'error',
          );
      } else {
        document.getElementById('sync-text').textContent = 'Copia local cifrada';
        this.showToast(
          'Archivo importado. Los cambios se guardarán localmente cifrados; exporta una copia para guardarla fuera.',
          'info',
        );
      }
      this.updateStorageStatus();
    } catch (e) {
      password = '';
      document.getElementById('vault-password-input').value = '';
      if (e.name !== 'AbortError') this.showToast('Error al abrir el archivo: ' + e.message, 'error');
    }
  }

  async unlockVault() {
    if (safeStorageGet('apple_vault_encrypted_v2')) return this.openLocalVault();
    return this.openVaultFromFile();
  }

  async openLocalVault() {
    let password = document.getElementById('vault-password-input').value;
    if (!password) {
      this.showToast('Introduce la contraseña de la bóveda.', 'error');
      return;
    }
    const encrypted = safeStorageGet('apple_vault_encrypted_v2');
    if (!encrypted) {
      this.showToast('No existe ninguna bóveda local cifrada.', 'error');
      this.updateLocalVaultButton();
      return;
    }
    const opened = await this.unlockVaultWithFile(encrypted, password);
    password = '';
    if (opened) {
      this.fileHandle = null;
      document.getElementById('sync-text').textContent = 'Copia local cifrada';
      this.updateStorageStatus();
    }
  }

  async createNewVaultModal() {
    if (
      safeStorageGet('apple_vault_encrypted_v2') &&
      !confirm(
        'Ya existe una bóveda cifrada local. Crear otra sustituirá esa copia local. Exporta primero la bóveda existente si necesitas conservarla. ¿Crear la nueva bóveda?',
      )
    )
      return;
    let password = document.getElementById('vault-password-input').value;
    const passwordError = this.validateNewPassword(password);
    if (passwordError) {
      this.showToast(passwordError, 'error');
      return;
    }
    this.fileHandle = null;
    this.db = this.getEmptyDefaultDB();
    await this.prepareEncryptionKey(password);
    password = '';
    document.getElementById('vault-password-input').value = '';
    document.getElementById('lock-screen').classList.add('hidden');
    document.getElementById('app-container').classList.remove('hidden');
    this.updateStorageStatus();
    this.showToast('Bóveda creada. Preparando el guardado…', 'info');
    this.renderAll();
    await this.saveData({ silent: true });
  }

  async loadDemoData() {
    if (this.isVaultUnlocked()) {
      if (!confirm('La demo se abrirá tras bloquear la sesión. ¿Continuar?')) return;
      sessionStorage.setItem('demoNext', '1');
      return this.lockVault();
    }
    this.demo = true;
    $('vault-password-input').value = '';
    await this.prepareEncryptionKey(crypto.randomUUID());
    this.db = this.generateDemoDataset();
    document.getElementById('lock-screen').classList.add('hidden');
    document.getElementById('app-container').classList.remove('hidden');
    this.setupPlus();
    this.p.goals.push({
      name: 'Fondo de emergencia',
      value: 240000,
      target: 600000,
      monthly: 20000,
      date: shift(month(), 18) + '-01',
      id: uid(),
    });
    this.updateStorageStatus();
    $('sidebar-file-status').textContent = 'Demo temporal';
    this.switchTab('home');
    this.status('Demo · sin guardar');
    return;
  }
  // Bloquea la sesión: espera los guardados pendientes (con la clave aún en memoria), borra claves, datos y
  // lo pintado en pantalla, y recarga la página para que no quede nada descifrado en la memoria ni en el DOM.
  async lockVault({ reason = 'manual' } = {}) {
    if (this._locking) return;
    this._locking = true;
    if (reason === 'inactivity') {
      document.getElementById('editor').close();
      document.body.style.visibility = 'hidden';
    }
    try {
      // Un guardado pendiente se queda sin clave si se bloquea antes de que termine; se espera a que se vacíe la cola.
      try {
        await this.saveQueue;
        if (this.dirty && !(await this.saveData())) {
          if (reason === 'manual' && !confirm('Hay cambios sin guardar. ¿Bloquear y descartarlos?'))
            return;
        }
      } catch (error) {
        /* los errores de guardado ya se notificaron al usuario */
      }

      this.p = null;
      this.ledgerEngine.clear();
      $('editor').replaceChildren();
      this.dirty = false;
      document.getElementById('tab-plus').replaceChildren();
      document.getElementById('editor').close();
      this.cryptoKey = null;
      this.vaultSalt = null;
      this.fileHandle = null;
      Object.values(this.charts || {}).forEach((chart) => {
        try {
          if (chart && typeof chart.destroy === 'function') chart.destroy();
        } catch (e) {
          /* limpieza defensiva */
        }
      });
      this.charts = {};
      this._lastValuation = null;
      this.recurringDueItems = [];
      this.expandedLoans = new Set();
      this.expandedCategoryExpenses = new Set();
      this._loanTxCache = null;
      this.categoryExpenseRows = [];
      this._categoryTrendSignature = null;
      this.categoryTrendId = undefined;
      this._settleLoanId = null;
      this.db = this.getEmptyDefaultDB();
      document.getElementById('app-container').classList.add('hidden');
      document.getElementById('lock-screen').classList.remove('hidden');
      document.getElementById('vault-password-input').value = '';
      const newPasswordInput = document.getElementById('new-pass-input');
      if (newPasswordInput) newPasswordInput.value = '';
      this.wipeRenderedData();
      this.updateLocalVaultButton();
      this.updateStorageStatus();
      try {
        sessionStorage.setItem('apple_vault_lock_notice', reason);
      } catch (error) {
        /* sin sessionStorage: solo se pierde el aviso */
      }
      window.location.reload();
    } finally {
      this._locking = false;
      document.body.style.visibility = '';
    }
  }

  // Vacía lo que se pintó con datos financieros (tablas, listas, gráficos, formularios y ventanas).
  // La recarga que sigue al bloqueo lo borra todo; esto cubre el instante previo y el caso de que no se produzca.
  wipeRenderedData() {
    document
      .querySelectorAll(
        'tbody, tfoot, [id$="-list"], [id$="-grid"], #modal-container, #lv-result, #lv-sim-result, #analysis-loans-summary',
      )
      .forEach((element) => {
        element.innerHTML = '';
      });
    document.querySelectorAll('canvas').forEach((canvas) => {
      canvas.width = canvas.width;
    });
    document.querySelectorAll('input, textarea').forEach((field) => {
      if (field.type === 'checkbox' || field.type === 'radio') field.checked = false;
      else field.value = '';
    });
    document.querySelectorAll('select').forEach((select) => {
      select.selectedIndex = 0;
    });
  }

  // ---------- Bloqueo automático por inactividad ----------
  getAutoLockMinutes() {
    const stored = safeStorageGet('apple_vault_autolock_minutes');
    if (stored === null || stored === undefined) return 10;
    const minutes = Number(stored);
    return [0, 5, 10, 15, 30].includes(minutes) ? minutes : 10;
  }

  setAutoLockMinutes(value) {
    const minutes = Number(value);
    if (![0, 5, 10, 15, 30].includes(minutes)) return;
    safeStorageSet('apple_vault_autolock_minutes', String(minutes));
    this.registerActivity();
    this.showToast(
      minutes === 0
        ? 'Bloqueo automático desactivado.'
        : `La bóveda se bloqueará tras ${minutes} minutos sin actividad.`,
      'info',
    );
  }

  registerActivity() {
    this._lastActivity = Date.now();
    this._autoLockWarned = false;
  }

  startAutoLockWatch() {
    if (this._autoLockStarted) return;
    this._autoLockStarted = true;
    const select = document.getElementById('autolock-select');
    if (select) select.value = String(this.getAutoLockMinutes());
    this._lastActivity = Date.now();
    ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart', 'input'].forEach((type) => {
      document.addEventListener(type, () => this.registerActivity(), { passive: true, capture: true });
    });
    // Con la pestaña en segundo plano los temporizadores se frenan: se comprueba al volver.
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') this.checkAutoLock();
    });
    window.addEventListener('focus', () => this.checkAutoLock());
    this._autoLockTimer = setInterval(() => this.checkAutoLock(), 5000);
  }

  checkAutoLock() {
    if (!this.isVaultUnlocked() || this._locking) return;
    const minutes = this.getAutoLockMinutes();
    if (!minutes) return;
    const limit = minutes * 60000;
    const idle = Date.now() - (this._lastActivity || Date.now());
    if (idle >= limit) {
      this.lockVault({ reason: 'inactivity' });
    } else if (limit - idle <= 30000 && !this._autoLockWarned) {
      this._autoLockWarned = true;
      this.showToast(
        'La bóveda se bloqueará en menos de 30 segundos por inactividad. Mueve el ratón o toca la pantalla para continuar.',
        'info',
      );
    }
  }

  persist(...args) {
    return this.vaultStore.persist(...args);
  }

  async saveVaultToFileSavePicker() {
    if (this.demo) return this.showToast('Demo temporal. Crea una bóveda para guardar.', 'info');
    if (!this.isVaultUnlocked()) {
      this.showToast('Desbloquea primero la bóveda.', 'error');
      return;
    }
    try {
      await this.saveQueue;
      const encryptedStr = await CryptoVaultEngine.encrypt(this.db, null, {
        key: this.cryptoKey,
        salt: this.vaultSalt,
        iterations: CryptoVaultEngine.ITERATIONS,
      });
      if (window.isSecureContext && 'showSaveFilePicker' in window) {
        const handle = await window.showSaveFilePicker({
          suggestedName: 'finanzas_vault.vault',
          types: [
            { description: 'Archivo de bóveda cifrada', accept: { 'application/json': ['.vault'] } },
          ],
        });
        const writable = await handle.createWritable();
        await writable.write(encryptedStr);
        await writable.close();
        this.fileHandle = handle;
        this.dirty = false;
        this.status('Archivo vinculado · ' + handle.name);
        document.getElementById('sync-text').textContent = handle.name;
        if (!safeStorageSet('apple_vault_encrypted_v2', encryptedStr))
          this.status('La copia local no se ha actualizado. Conserva el archivo externo.', true);
        else this.dirty = false;
        this.updateLocalVaultButton();
        this.updateStorageStatus();
        this.showToast('Archivo cifrado guardado y vinculado.', 'success');
      } else {
        this.downloadStringAsFile(encryptedStr, 'finanzas_vault.vault');
        if (!safeStorageSet('apple_vault_encrypted_v2', encryptedStr))
          this.status('La copia local no se ha actualizado. Conserva el archivo externo.', true);
        else this.dirty = false;
        this.updateLocalVaultButton();
        this.showToast(
          'Copia cifrada descargada; la bóveda también se conserva cifrada en este navegador si hay espacio disponible.',
          'success',
        );
      }
    } catch (e) {
      if (e.name !== 'AbortError') this.showToast('Error al guardar el archivo: ' + e.message, 'error');
    }
  }

  downloadStringAsFile(str, filename) {
    const blob = new Blob([str], { type: 'application/octet-stream' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  exportDecryptedJSON() {
    if (
      !confirm(
        'Este archivo contendrá tus datos financieros sin cifrar. Cualquier persona que lo obtenga podrá leerlos. ¿Quieres continuar?',
      )
    )
      return;
    const str = JSON.stringify(this.db, null, 2);
    this.downloadStringAsFile(str, 'finanzas_backup_sin_cifrar.json');
    this.showToast(
      'Se ha generado una copia sin cifrar. Guárdala con cuidado y elimínala cuando ya no la necesites.',
      'warning',
    );
  }

  // Contrato de intercambio con futuras aplicaciones de escritorio.
  // Contenedor JSON UTF-8 v2. PBKDF2-SHA256, sal de 16 bytes, IV de 12 bytes.
  // AES-256-GCM sin AAD. ciphertext incluye al final la etiqueta de 16 bytes.
  // El formato original conserva importes en euros. plus.version 2 usa céntimos
  // enteros para cuentas, transferencias, reservas, patrimonio y saldos de deuda.
  // plus.trash conserva el modelo original de movimientos en euros.
  getEmptyDefaultDB() {
    return {
      transactions: [],
      selectedMonth: this.selectedMonth || this.monthKeyFromDate(new Date()),
      categories: [
        {
          id: 'cat_salario',
          name: 'Salario e Ingresos',
          type: 'income',
          icon: '💰',
          color: '#30D158',
          budget: 0,
          group: 'savings',
        },
        {
          id: 'cat_vivienda',
          name: 'Vivienda y Alquiler',
          type: 'expense',
          icon: '🏠',
          color: '#0A84FF',
          budget: 1200,
          group: 'needs',
        },
        {
          id: 'cat_alimentacion',
          name: 'Supermercado y Comida',
          type: 'expense',
          icon: '🛒',
          color: '#FF9F0A',
          budget: 450,
          group: 'needs',
        },
        {
          id: 'cat_ocio',
          name: 'Ocio y Restaurantes',
          type: 'expense',
          icon: '🍿',
          color: '#BF5AF2',
          budget: 250,
          group: 'wants',
        },
        {
          id: 'cat_suscripciones',
          name: 'Servicios y Suscripciones',
          type: 'expense',
          icon: '📱',
          color: '#FF453A',
          budget: 80,
          group: 'wants',
        },
        {
          id: 'cat_inversion',
          name: 'Inversión y Ahorro',
          type: 'expense',
          icon: '📈',
          color: '#30D158',
          budget: 500,
          group: 'savings',
        },
        {
          id: 'cat_prestamos',
          name: 'Préstamos y Financiación',
          type: 'expense',
          icon: '🏦',
          color: '#64D2FF',
          budget: 0,
          group: 'needs',
        },
      ],
      loans: [],
      settings: { currency: '€' },
    };
  }

  generateDemoDataset() {
    const db = this.getEmptyDefaultDB();
    const now = new Date();
    const y = now.getFullYear();
    const m = now.getMonth();

    this.selectedMonth = this.monthKeyFromDate(now);
    this.syncMonthPicker();
    db.selectedMonth = this.selectedMonth;
    const monthsToGenerate = Array.from({ length: 15 }, (_, i) => i); // Current month and 2 past months

    monthsToGenerate.forEach((offset) => {
      const d = new Date(y, m - offset, 1);
      const monthStr = this.monthKeyFromDate(d);

      // Income
      db.transactions.push({
        id: 'tx_demo_inc_' + monthStr,
        concept: 'Nómina Empresa / Honorarios',
        amount: 3200 + ((offset * 71) % 340),
        type: 'income',
        category: 'cat_salario',
        date: `${monthStr}-01`,
        recurrence: 'monthly',
        notes: 'Ingreso principal mensual',
      });

      // Expenses
      db.transactions.push({
        id: 'tx_demo_rent_' + monthStr,
        concept: 'Alquiler Vivienda / Hipoteca',
        amount: 950,
        type: 'expense',
        category: 'cat_vivienda',
        date: `${monthStr}-05`,
        recurrence: 'monthly',
        notes: 'Pago mensual',
      });

      db.transactions.push({
        id: 'tx_demo_groceries1_' + monthStr,
        concept: 'Compra Semanal Mercadona',
        amount: 145.5 + ((offset * 37) % 120),
        type: 'expense',
        category: 'cat_alimentacion',
        date: `${monthStr}-08`,
        recurrence: 'none',
        notes: 'Comestibles',
      });

      db.transactions.push({
        id: 'tx_demo_groceries2_' + monthStr,
        concept: 'Compra Semanal Carrefour',
        amount: 120.2,
        type: 'expense',
        category: 'cat_alimentacion',
        date: `${monthStr}-20`,
        recurrence: 'none',
        notes: 'Frutas y Verduras',
      });

      db.transactions.push({
        id: 'tx_demo_dining_' + monthStr,
        concept: 'Cena Restaurante con Amigos',
        amount: 85.0,
        type: 'expense',
        category: 'cat_ocio',
        date: `${monthStr}-14`,
        recurrence: 'none',
        notes: 'Salida de fin de semana',
      });

      db.transactions.push({
        id: 'tx_demo_subs_' + monthStr,
        concept: 'Netflix + Spotify + Cloud',
        amount: 32.99,
        type: 'expense',
        category: 'cat_suscripciones',
        date: `${monthStr}-10`,
        recurrence: 'monthly',
        notes: 'Suscripciones digitales',
      });

      db.transactions.push({
        id: 'tx_demo_inv_' + monthStr,
        concept: 'Aportación Fondo Indexado (ETF)',
        amount: 600,
        type: 'expense',
        category: 'cat_inversion',
        date: `${monthStr}-02`,
        recurrence: 'monthly',
        notes: 'Ahorro automático',
      });
    });

    // Préstamo de ejemplo: sus cuotas se añaden solas como gasto en cada mes.
    const demoLoanStart = this.localDateInputValue(new Date(y, m - 14, 5));
    db.loans = [
      {
        id: 'loan_demo_coche',
        name: 'Préstamo coche',
        lender: 'Banco Demo',
        type: 'car',
        category: 'cat_prestamos',
        startDate: demoLoanStart,
        firstPaymentDate: demoLoanStart,
        frequency: 1,
        installments: 48,
        installmentAmount: 245,
        lastInstallmentAmount: 0,
        extraPerInstallment: 0,
        principal: 10500,
        totalAmount: 11760,
        interestRate: 6.5,
        apr: 7.2,
        openingFee: 0,
        includePast: true,
        cancelledOn: '',
        notes: 'Préstamo de ejemplo',
      },
    ];

    return db;
  }

  toggleNavGroup(groupName) {
    const toggle = document.getElementById(`nav-group-${groupName}-toggle`);
    const submenu = document.getElementById(`nav-group-${groupName}`);
    if (!toggle || !submenu) return;
    const willOpen = toggle.getAttribute('aria-expanded') !== 'true';
    toggle.setAttribute('aria-expanded', String(willOpen));
    submenu.hidden = !willOpen;
    const chevron = toggle.querySelector('.nav-group-chevron');
    if (chevron) {
      chevron.classList.toggle('fa-chevron-down', willOpen);
      chevron.classList.toggle('fa-chevron-right', !willOpen);
    }
  }

  switchTab(tabName) {
    this.activeTab = tabName;
    document.getElementById('main-viewport').scrollTop = 0;
    this.updateHeaderControlsVisibility();
    const mainViewport = document.getElementById('main-viewport');
    if (mainViewport)
      mainViewport.classList.toggle(
        'transactions-fixed-layout',
        tabName === 'transactions' || tabName === 'monthly-summary',
      );
    document.querySelectorAll('.tab-content').forEach((el) => el.classList.add('hidden'));
    document.querySelectorAll('.nav-btn').forEach((el) => {
      el.classList.remove('bg-white/15', 'text-white', 'shadow-md');
    });

    const targetTab = document.getElementById(`tab-${tabName}`);
    if (targetTab) targetTab.classList.remove('hidden');

    const navBtn = document.getElementById(`nav-${tabName}`);
    if (navBtn) navBtn.classList.add('bg-white/15', 'text-white', 'shadow-md');

    const parentGroup = {
      transactions: 'management',
      categories: 'management',
      loans: 'management',
      'loan-valuator': 'management',
      analysis: 'analysis',
      'monthly-summary': 'analysis',
      'category-expenses': 'analysis',
      insights: 'analysis',
      settings: 'system',
    }[tabName];
    // Al abrir una sección de un grupo se despliega ese grupo y se pliegan los demás.
    // El Resumen del mes no pertenece a ningún grupo: no modifica el estado de los desplegables.
    if (parentGroup) {
      ['management', 'analysis', 'system'].forEach((groupName) => {
        const toggle = document.getElementById(`nav-group-${groupName}-toggle`);
        const submenu = document.getElementById(`nav-group-${groupName}`);
        if (!toggle || !submenu) return;
        const shouldOpen = groupName === parentGroup;
        toggle.setAttribute('aria-expanded', String(shouldOpen));
        submenu.hidden = !shouldOpen;
        const chevron = toggle.querySelector('.nav-group-chevron');
        if (chevron) {
          chevron.classList.toggle('fa-chevron-down', shouldOpen);
          chevron.classList.toggle('fa-chevron-right', !shouldOpen);
        }
      });
    }

    const titles = {
      ...PAGES,
      dashboard: 'Resumen del mes',
      transactions: 'Movimientos',
      categories: 'Categorías y Presupuestos',
      'monthly-summary': 'Resumen Mensual',
      loans: 'Préstamos y Financiación',
      'loan-valuator': 'Valorar una Financiación',
      'category-expenses': 'Gastos por Categoría',
      analysis: 'Análisis Mensual y Comparativas',
      insights: 'Asistente Financiero Inteligente',
      settings: 'Ajustes y Seguridad',
    };
    document.getElementById('page-title').innerText = titles[tabName] || 'Gestor Financiero 2.1';

    this.renderAll();
  }

  syncMonthPicker() {
    const label = document.getElementById('global-month-picker-label');
    const yearLabel = document.getElementById('month-picker-year');
    const grid = document.getElementById('month-picker-grid');
    if (!label || !yearLabel || !grid) return;

    const selected = /^\d{4}-(0[1-9]|1[0-2])$/.test(this.selectedMonth || '')
      ? this.selectedMonth
      : this.monthKeyFromDate(new Date());
    const [selectedYearText, selectedMonthText] = selected.split('-');
    const selectedYear = Number(selectedYearText);
    const selectedMonth = Number(selectedMonthText);
    const monthNames = [
      'Enero',
      'Febrero',
      'Marzo',
      'Abril',
      'Mayo',
      'Junio',
      'Julio',
      'Agosto',
      'Septiembre',
      'Octubre',
      'Noviembre',
      'Diciembre',
    ];
    const shortNames = [
      'Ene',
      'Feb',
      'Mar',
      'Abr',
      'May',
      'Jun',
      'Jul',
      'Ago',
      'Sep',
      'Oct',
      'Nov',
      'Dic',
    ];

    label.textContent = `${monthNames[selectedMonth - 1]} ${selectedYear}`;
    if (!this.monthPickerYear || !Number.isInteger(this.monthPickerYear))
      this.monthPickerYear = selectedYear;
    yearLabel.textContent = String(this.monthPickerYear);
    grid.innerHTML = '';
    const current = this.monthKeyFromDate(new Date());
    for (let index = 0; index < 12; index++) {
      const monthValue = `${this.monthPickerYear}-${String(index + 1).padStart(2, '0')}`;
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'month-option';
      button.textContent = shortNames[index];
      button.setAttribute('aria-label', `${monthNames[index]} ${this.monthPickerYear}`);
      if (monthValue === selected) {
        button.classList.add('is-selected');
        button.setAttribute('aria-pressed', 'true');
      } else {
        button.setAttribute('aria-pressed', 'false');
      }
      if (monthValue === current) button.classList.add('is-current');
      button.addEventListener('click', () => {
        this.changeSelectedMonth(monthValue);
        this.closeMonthPicker();
      });
      grid.appendChild(button);
    }
  }

  toggleMonthPicker() {
    const popover = document.getElementById('month-picker-popover');
    const trigger = document.getElementById('month-picker-trigger');
    if (!popover || !trigger) return;
    if (popover.hidden) {
      const match = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(this.selectedMonth || '');
      this.monthPickerYear = match ? Number(match[1]) : new Date().getFullYear();
      this.syncMonthPicker();
      popover.hidden = false;
      trigger.setAttribute('aria-expanded', 'true');
    } else {
      this.closeMonthPicker();
    }
  }

  closeMonthPicker() {
    const popover = document.getElementById('month-picker-popover');
    const trigger = document.getElementById('month-picker-trigger');
    if (popover) popover.hidden = true;
    if (trigger) trigger.setAttribute('aria-expanded', 'false');
  }

  shiftMonthPickerYear(amount) {
    const match = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(this.selectedMonth || '');
    const baseYear = Number.isInteger(this.monthPickerYear)
      ? this.monthPickerYear
      : match
        ? Number(match[1])
        : new Date().getFullYear();
    this.monthPickerYear = Math.max(1900, Math.min(2100, baseYear + amount));
    this.syncMonthPicker();
  }

  changeSelectedMonth(monthVal) {
    if (monthVal) {
      this.selectedMonth = /^\d{4}-(0[1-9]|1[0-2])$/.test(monthVal)
        ? monthVal
        : this.monthKeyFromDate(new Date());
      this.syncMonthPicker();
      this.db.selectedMonth = this.selectedMonth;
      this.updateMonthBadgeDisplay();
      this.renderAll();
      this.saveData({ silent: true });
    }
  }

  updateMonthBadgeDisplay() {
    const [year, month] = this.selectedMonth.split('-');
    const monthNames = [
      'Enero',
      'Febrero',
      'Marzo',
      'Abril',
      'Mayo',
      'Junio',
      'Julio',
      'Agosto',
      'Septiembre',
      'Octubre',
      'Noviembre',
      'Diciembre',
    ];
    const name = monthNames[parseInt(month, 10) - 1] || '';
    document.getElementById('current-month-display').innerText = `${name} ${year}`;
  }

  renderAll() {
    this.setupPlus();
    if (this.paintPlus()) return;
    if (this.activeTab === 'dashboard') this.renderDashboard();
    else if (this.activeTab === 'transactions') this.renderTransactionsTable();
    else if (this.activeTab === 'categories') this.renderCategoriesGrid();
    else if (this.activeTab === 'loans') this.renderLoansTab();
    else if (this.activeTab === 'category-expenses') this.renderCategoryExpensesTab();
    else if (this.activeTab === 'monthly-summary') this.renderMonthlySummaryTab();
    else if (this.activeTab === 'analysis') this.renderAnalysisTab();
    else if (this.activeTab === 'insights') this.renderInsightsTab();
    else if (this.activeTab === 'loan-valuator') this.renderReferenceRatesEditor();
  }

  formatCurrency(amount) {
    return moneyFormat.format(Money.round(amount) || 0);
  }

  // FILTER HELPER: Get transactions for a given YYYY-MM
  getTransactionsForMonth(...args) {
    return this.ledgerEngine.getTransactionsForMonth(...args);
  }
  // ---------- Préstamos y financiación ----------
  getLoanTypes(...args) {
    return this.loansEngine.getLoanTypes(...args);
  }

  getLoanFrequencies(...args) {
    return this.loansEngine.getLoanFrequencies(...args);
  }

  // Valida y normaliza un préstamo (formulario y archivo importado). Lanza un Error con el motivo.
  sanitizeLoanRecord(...args) {
    return this.loansEngine.sanitizeLoanRecord(...args);
  }

  // Cuota, última cuota e importe total se pueden dar en cualquier combinación: se completa lo que falta.
  resolveLoanAmounts(...args) {
    return this.loansEngine.resolveLoanAmounts(...args);
  }

  // Calendario de cuotas: fecha e importe de cada una (periodicidad, última cuota distinta y cancelación).
  getLoanSchedule(...args) {
    return this.loansEngine.getLoanSchedule(...args);
  }

  // Movimientos "virtuales": una cuota de gasto por cada fecha del calendario (más la comisión de apertura).
  // No se guardan como transacciones: salen del préstamo, así que editar o borrar el préstamo los actualiza.
  getLoanTransactions(...args) {
    return this.loansEngine.getLoanTransactions(...args);
  }

  getAllTransactions(...args) {
    return this.ledgerEngine.getAllTransactions(...args);
  }

  // Para saldos: las cuotas futuras todavía no se han pagado, así que no restan del balance.
  getBalanceTransactions(...args) {
    return this.ledgerEngine.getBalanceTransactions(...args);
  }
  getLoanStats(...args) {
    return this.loansEngine.getLoanStats(...args);
  }

  // Importe total del préstamo: el que escribió el usuario o, si no lo indicó, el que resulta de sumar
  // todas las cuotas del plan completo (con la última cuota distinta y el seguro/otros gastos por cuota)
  // más la comisión de apertura. La cancelación anticipada no reduce el total del contrato.
  getLoanTotal(...args) {
    return this.loansEngine.getLoanTotal(...args);
  }

  // Resultado de una liquidación: cuotas que se evitan, ahorro frente a ellas y coste real del préstamo
  // (entrada + cuotas pagadas + comisión de apertura + liquidación + comisión de cancelación).
  getLoanSettlement(...args) {
    return this.loansEngine.getLoanSettlement(...args);
  }

  getLoanInstallmentsTotal(...args) {
    return this.loansEngine.getLoanInstallmentsTotal(...args);
  }

  // Compromisos de préstamo activos en un mes, con su equivalente mensual (para gastos fijos y proyecciones).
  getLoanSeries(...args) {
    return this.loansEngine.getLoanSeries(...args);
  }

  // Orden de los movimientos en las tablas: fecha descendente y, dentro del mismo día, orden de
  // inserción inverso (el último movimiento registrado aparece arriba). Editar un movimiento no
  // cambia su posición, porque se sustituye en su sitio.
  getNewestFirstComparator() {
    const insertionOrder = new Map(this.db.transactions.map((tx, index) => [tx.id, index]));
    return (a, b) => {
      const dateDifference = String(b.date).slice(0, 10).localeCompare(String(a.date).slice(0, 10));
      if (dateDifference !== 0) return dateDifference;
      return (insertionOrder.get(b.id) ?? -1) - (insertionOrder.get(a.id) ?? -1);
    };
  }

  // ---------- Helpers de fechas y variaciones ----------
  monthLabelLong(monthKey) {
    const names = [
      'enero',
      'febrero',
      'marzo',
      'abril',
      'mayo',
      'junio',
      'julio',
      'agosto',
      'septiembre',
      'octubre',
      'noviembre',
      'diciembre',
    ];
    const [year, month] = String(monthKey).split('-').map(Number);
    return names[month - 1] ? `${names[month - 1]} ${year}` : String(monthKey);
  }

  // Variación porcentual; null cuando no hay base de comparación (evita mostrar "+0.0%" engañoso).
  percentChange(current, previous) {
    return previous > 0 ? ((current - previous) / previous) * 100 : null;
  }

  normalizeConcept(value) {
    return String(value || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  addMonthsClamped(isoDate, months) {
    const [year, month, day] = isoDate.split('-').map(Number);
    const first = new Date(year, month - 1 + months, 1);
    const lastDay = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
    return new Date(first.getFullYear(), first.getMonth(), Math.min(day, lastDay));
  }

  isRecurringTx(...args) {
    return this.forecastEngine.isRecurringTx(...args);
  }

  // ---------- Recurrencia ----------
  // Cada ingreso o gasto marcado como mensual/anual es un "compromiso". Si el mismo concepto
  // (mismo tipo, categoría y recurrencia) se repite en varios meses, cuenta solo el último mes
  // registrado; pero TODOS los movimientos de ese concepto dentro de ese mes cuentan por separado,
  // así que dos ingresos mensuales distintos nunca se pisan entre sí.
  // Un compromiso se da por activo mientras su último registro tenga como máximo 12 meses
  // (mensuales) o 24 meses (anuales); pasado ese tiempo se considera cancelado.
  getRecurringSeries(...args) {
    return this.forecastEngine.getRecurringSeries(...args);
  }

  getRecurringSummary(...args) {
    return this.forecastEngine.getRecurringSummary(...args);
  }

  // Calendario de vencimientos de los próximos `horizonDays` días: todas las fechas previstas de
  // todos los compromisos activos. Un compromiso mensual puede aparecer dos veces si le tocan dos
  // fechas dentro del periodo. La primera fecha anterior a hoy y sin registrar se marca como pendiente.
  getRecurringDue(...args) {
    return this.forecastEngine.getRecurringDue(...args);
  }

  // Media mensual de ingresos y gastos NO recurrentes de los últimos 3 meses cerrados
  // (si el mes seleccionado es el actual, el mes en curso no cuenta porque está incompleto).
  getVariableMonthlyAverage(...args) {
    return this.forecastEngine.getVariableMonthlyAverage(...args);
  }

  // Cierre estimado del gasto de un mes: fijos (recurrentes registrados + pendientes de registrar)
  // más el gasto variable proyectado al ritmo diario del mes en curso.
  getMonthExpenseForecast(...args) {
    return this.forecastEngine.getMonthExpenseForecast(...args);
  }

  // Periodicidad de un movimiento fijo: 12 si es un pago anual, N si es una cuota de préstamo cada N meses.
  getTxPeriodMonths(...args) {
    return this.forecastEngine.getTxPeriodMonths(...args);
  }

  // ---------- Aviso uniforme de prorrateo en los importes fijos ----------
  // Los pagos anuales (y las cuotas de préstamo no mensuales) se reparten entre 12 meses para obtener un gasto
  // fijo mensual comparable. Todos los sitios que muestran un importe fijo usan este mismo aviso, con el
  // mismo distintivo y la misma redacción:
  //   "prorated": importe mensual que YA incluye esa parte prorrateada (÷ 12).
  //   "charged":  importe de un mes concreto, con los pagos anuales de ese mes enteros (sin prorratear).
  prorationNoun(count, type = 'expense') {
    if (type === 'income')
      return count === 1 ? 'cobro anual o no mensual' : 'cobros anuales o no mensuales';
    return count === 1 ? 'pago anual o no mensual' : 'pagos anuales o no mensuales';
  }

  prorationNoticeParts(info) {
    const fmt = (value) => this.formatCurrency(value);
    const type = info.type || 'expense';
    const dividedTitle =
      'Los pagos anuales y las cuotas no mensuales se reparten entre 12 meses para obtener un importe mensual comparable.';
    if (info.mode === 'prorated') {
      if (!(info.count > 0)) return null;
      return {
        label: '÷ 12',
        title: dividedTitle,
        text: `Incluye ${fmt(info.monthly)} al mes por prorratear ${info.count} ${this.prorationNoun(info.count, type)} (${fmt(info.monthly * 12)} al año ÷ 12).`,
      };
    }
    if (info.mode === 'summary') {
      if (!(info.expenseCount > 0) && !(info.incomeCount > 0)) return null;
      const parts = [];
      if (info.expenseCount > 0) parts.push(`gastos ${fmt(info.expenseMonthly)}/mes`);
      if (info.incomeCount > 0) parts.push(`ingresos ${fmt(info.incomeMonthly)}/mes`);
      return {
        label: '÷ 12',
        title: dividedTitle,
        text: `Los importes fijos incluyen pagos anuales o no mensuales prorrateados (÷ 12): ${parts.join(' e ')}.`,
      };
    }
    if (info.mode === 'net') {
      if (!(info.expenseCount > 0) && !(info.incomeCount > 0)) return null;
      return {
        label: '÷ 12',
        title: dividedTitle,
        text: 'Calculado con los pagos anuales o no mensuales ya prorrateados.',
      };
    }
    if (info.mode === 'charged') {
      const title =
        'Este importe es lo que se cobra realmente en el mes: los pagos anuales solo cuentan en el mes en que se cobran.';
      if (info.count > 0) {
        return {
          label: 'Sin prorratear',
          title,
          text: `Incluye ${fmt(info.amount)} de ${info.count} ${this.prorationNoun(info.count, type)} de este mes, sin prorratear (equivale a ${fmt(info.equivalent)} al mes).`,
        };
      }
      if (info.fallbackMonthly > 0) {
        return {
          label: 'Sin prorratear',
          title,
          text: `Este mes no se cobra ningún pago anual o no mensual; el gasto fijo mensual los prorratea (${fmt(info.fallbackMonthly)} al mes).`,
        };
      }
    }
    return null;
  }

  // Mismo aviso como texto plano (para recomendaciones) y como HTML con su distintivo.
  prorationText(info) {
    const parts = this.prorationNoticeParts(info);
    return parts ? parts.text : '';
  }

  prorationNoticeHtml(info) {
    const parts = this.prorationNoticeParts(info);
    if (!parts) return '';
    return `<span class="inline-flex items-center px-1.5 py-0.5 mr-1.5 rounded bg-apple-blue/15 text-apple-blue text-[10px] font-semibold align-middle" title="${escapeHTML(parts.title)}">${escapeHTML(parts.label)}</span>${escapeHTML(parts.text)}`;
  }

  setProrationNotice(id, info) {
    const element = document.getElementById(id);
    if (!element) return;
    const html = info ? this.prorationNoticeHtml(info) : '';
    element.innerHTML = html;
    element.classList.toggle('hidden', !html);
  }

  renderRecurringPanel(summary, dueItems) {
    const setText = (id, text) => {
      const el = document.getElementById(id);
      if (el) el.textContent = text;
    };
    setText('recurring-fixed-income', this.formatCurrency(summary.income));
    setText('recurring-fixed-expense', this.formatCurrency(summary.expense));
    const proratedInfo = summary.prorated || {
      income: { monthly: 0, count: 0 },
      expense: { monthly: 0, count: 0 },
    };
    this.setProrationNotice('recurring-fixed-income-note', {
      mode: 'prorated',
      type: 'income',
      monthly: proratedInfo.income.monthly,
      count: proratedInfo.income.count,
    });
    this.setProrationNotice('recurring-fixed-expense-note', {
      mode: 'prorated',
      type: 'expense',
      monthly: proratedInfo.expense.monthly,
      count: proratedInfo.expense.count,
    });
    this.setProrationNotice('recurring-fixed-net-note', {
      mode: 'net',
      expenseCount: proratedInfo.expense.count,
      incomeCount: proratedInfo.income.count,
    });
    const netElement = document.getElementById('recurring-fixed-net');
    if (netElement) {
      netElement.textContent = `${summary.net < 0 ? '−' : summary.net > 0 ? '+' : ''}${this.formatCurrency(Math.abs(summary.net))}`;
      netElement.classList.remove('text-apple-green', 'text-apple-red', 'text-white');
      netElement.classList.add(
        summary.net > 0 ? 'text-apple-green' : summary.net < 0 ? 'text-apple-red' : 'text-white',
      );
    }

    this.recurringDueItems = dueItems;
    const list = document.getElementById('recurring-upcoming-list');
    const empty = document.getElementById('recurring-empty');
    if (!list || !empty) return;
    list.innerHTML = '';
    empty.classList.toggle('hidden', this.recurringDueItems.length > 0);
    this.recurringDueItems.forEach((item, index) => {
      const cat = this.db.categories.find((c) => c.id === item.tx.category) || {
        icon: '🏷️',
        name: 'General',
      };
      const isIncome = item.type === 'income';
      const row = document.createElement('div');
      row.className =
        'flex items-center justify-between gap-3 p-3 rounded-xl bg-white/5 border border-white/10';
      row.innerHTML = `
                        <div class="min-w-0">
                            <div class="text-xs font-medium text-white truncate">${escapeHTML(cat.icon)} ${escapeHTML(item.tx.concept)}</div>
                            <div class="text-[11px] ${item.overdue ? 'text-apple-orange' : 'text-gray-400'}">${item.overdue ? 'Sin registrar · ' : ''}${escapeHTML(formatDateDisplay(item.dueISO))} · ${item.isLoan ? 'Préstamo' : item.recurrence === 'annual' ? 'Anual' : 'Mensual'}</div>
                        </div>
                        <div class="flex items-center gap-3 shrink-0">
                            <span class="text-xs font-mono font-semibold ${isIncome ? 'text-apple-green' : 'text-white'}">${isIncome ? '+' : '-'}${this.formatCurrency(item.amount)}</span>
                            ${item.isLoan ? '<span class="text-[11px] text-gray-500">Automática</span>' : `<button type="button" onclick="app.registerRecurringDue(${index})" class="px-2.5 py-1 rounded-lg bg-apple-blue/20 text-apple-blue hover:bg-apple-blue/30 text-[11px] font-medium transition">Registrar</button>`}
                        </div>
                    `;
      list.appendChild(row);
    });
  }

  registerRecurringDue(index) {
    const item = (this.recurringDueItems || [])[index];
    if (!item) return;
    this.openTransactionModal(null, {
      concept: item.tx.concept,
      amount: item.amount,
      type: item.type,
      category: item.tx.category,
      date: item.dueISO,
      recurrence: item.recurrence,
      notes: '',
    });
  }

  renderDashboard() {
    const currentTxs = this.getTransactionsForMonth(this.selectedMonth);

    // Calculate Net Balance (total of all transactions in database up to now)

    const netBalance = this.totalCash() / 100;

    // Monthly metrics
    const monthlyIncome = Money.total(
      currentTxs.filter((t) => t.type === 'income'),
      (t) => Number(t.amount),
    );
    const monthlyExpenses = Money.total(
      currentTxs.filter((t) => t.type === 'expense'),
      (t) => Number(t.amount),
    );
    const monthlyBalance = (cents(monthlyIncome) - cents(monthlyExpenses)) / 100;
    const savingsRate = monthlyIncome > 0 ? (monthlyBalance / monthlyIncome) * 100 : null;

    // MoM comparison for income & expense
    const [y, m] = this.selectedMonth.split('-').map(Number);
    const prevMonthDate = new Date(y, m - 2, 1);
    const prevMonthStr = this.monthKeyFromDate(prevMonthDate);
    const prevTxs = this.getTransactionsForMonth(prevMonthStr);

    const prevIncome = Money.total(
      prevTxs.filter((t) => t.type === 'income'),
      (t) => Number(t.amount),
    );
    const prevExpense = Money.total(
      prevTxs.filter((t) => t.type === 'expense'),
      (t) => Number(t.amount),
    );

    const incomeMoM = this.percentChange(monthlyIncome, prevIncome);
    const expenseMoM = this.percentChange(monthlyExpenses, prevExpense);

    // Set KPIs
    document.getElementById('kpi-net-balance').innerText = this.formatCurrency(netBalance);
    document.getElementById('kpi-monthly-income').innerText = this.formatCurrency(monthlyIncome);
    document.getElementById('kpi-monthly-expenses').innerText = this.formatCurrency(monthlyExpenses);

    const monthlyBalanceElement = document.getElementById('kpi-monthly-balance');
    monthlyBalanceElement.innerText = this.formatCurrency(monthlyBalance);
    monthlyBalanceElement.classList.remove('text-apple-green', 'text-apple-red', 'text-apple-blue');
    monthlyBalanceElement.classList.add(
      monthlyBalance > 0
        ? 'text-apple-green'
        : monthlyBalance < 0
          ? 'text-apple-red'
          : 'text-apple-blue',
    );
    const monthlyBalanceNote = document.getElementById('kpi-monthly-balance-note');
    monthlyBalanceNote.innerHTML = `<i class="fa-solid ${monthlyBalance > 0 ? 'fa-arrow-trend-up text-apple-green' : monthlyBalance < 0 ? 'fa-arrow-trend-down text-apple-red' : 'fa-scale-balanced text-apple-blue'}"></i> ${monthlyBalance > 0 ? 'Superávit del mes' : monthlyBalance < 0 ? 'Déficit del mes' : 'Ingresos y gastos equilibrados'}`;

    document.getElementById('kpi-savings-rate').innerText =
      savingsRate === null ? '—' : `${savingsRate.toFixed(1)}%`;

    document.getElementById('kpi-income-mom-val').innerText =
      incomeMoM === null
        ? 'Sin datos del mes anterior'
        : `${incomeMoM >= 0 ? '+' : ''}${incomeMoM.toFixed(1)}% vs mes ant.`;
    document.getElementById('kpi-expense-mom-val').innerText =
      expenseMoM === null
        ? 'Sin datos del mes anterior'
        : `${expenseMoM >= 0 ? '+' : ''}${expenseMoM.toFixed(1)}% vs mes ant.`;

    // Render Dashboard Charts
    this.renderCashflowChart();
    this.renderCategoryDonutChart(currentTxs);

    // Render Recent Txs
    const recentTxs = [...currentTxs].sort(this.getNewestFirstComparator()).slice(0, 5);
    const tbody = document.getElementById('dashboard-recent-tx-tbody');
    tbody.innerHTML = '';

    recentTxs.forEach((tx) => {
      const cat = this.db.categories.find((c) => c.id === tx.category) || {
        icon: '🏷️',
        name: 'General',
      };
      const tr = document.createElement('tr');
      tr.className = 'hover:bg-white/5 transition';
      tr.innerHTML = `
                        <td class="py-2.5 text-gray-400">${escapeHTML(formatDateDisplay(tx.date))}</td>
                        <td class="py-2.5 font-medium text-white">${escapeHTML(tx.concept)}</td>
                        <td class="py-2.5 text-gray-400"><span class="mr-1">${escapeHTML(cat.icon)}</span> ${escapeHTML(cat.name)}</td>
                        <td class="py-2.5 text-right font-semibold ${tx.type === 'income' ? 'text-apple-green' : 'text-white'}">
                            ${tx.type === 'income' ? '+' : '-'}${this.formatCurrency(tx.amount)}
                        </td>
                    `;
      tbody.appendChild(tr);
    });

    // Render 50/30/20 Rule
    this.renderRule503020(monthlyIncome, currentTxs);
  }

  renderRule503020(monthlyIncome, currentTxs) {
    // Necesidades y deseos salen de los gastos registrados. El ahorro es lo que sobra
    // (ingresos − necesidades − deseos), así que incluye también lo que transfieras a ahorro.
    let needs = 0,
      wants = 0;
    currentTxs
      .filter((t) => t.type === 'expense')
      .forEach((tx) => {
        const cat = this.db.categories.find((c) => c.id === tx.category);
        const group = cat ? cat.group || 'wants' : 'wants';
        if (group === 'needs') needs = Money.add(needs, tx.amount);
        else if (group !== 'savings') wants = Money.add(wants, tx.amount);
      });

    const hasIncome = monthlyIncome > 0;
    const savings = hasIncome ? Money.add(monthlyIncome, -needs, -wants) : null;
    const toPct = (value) => (hasIncome && value !== null ? (value / monthlyIncome) * 100 : null);
    const needsPct = toPct(needs);
    const wantsPct = toPct(wants);
    const savingsPct = toPct(savings);
    const percentText = (value) => (value === null ? '—' : `${value.toFixed(0)}%`);
    const barWidth = (value) => `${Math.max(0, Math.min(100, value ?? 0))}%`;

    document.getElementById('rule-needs-val').innerText =
      `${this.formatCurrency(needs)} (${percentText(needsPct)})`;
    document.getElementById('rule-wants-val').innerText =
      `${this.formatCurrency(wants)} (${percentText(wantsPct)})`;
    document.getElementById('rule-savings-val').innerText = hasIncome
      ? `${this.formatCurrency(savings)} (${percentText(savingsPct)})`
      : '—';

    document.getElementById('rule-needs-bar').style.width = barWidth(needsPct);
    document.getElementById('rule-wants-bar').style.width = barWidth(wantsPct);
    document.getElementById('rule-savings-bar').style.width = barWidth(savingsPct);

    const statusBadge = document.getElementById('rule-status-badge');
    const setStatus = (text, tone) => {
      statusBadge.innerText = text;
      const tones = {
        neutral: 'bg-white/10 text-gray-400',
        good: 'bg-apple-green/20 text-apple-green',
        warn: 'bg-apple-orange/20 text-apple-orange',
        bad: 'bg-apple-red/20 text-apple-red',
      };
      statusBadge.className = `px-2 py-0.5 rounded text-xs font-medium ${tones[tone]}`;
    };

    if (!hasIncome) {
      setStatus('Sin ingresos registrados', 'neutral');
    } else if (savings < 0) {
      setStatus('Gastos superiores a ingresos', 'bad');
    } else {
      const issues = [];
      if (needsPct > 55) issues.push('Necesidades altas (objetivo 50%)');
      if (wantsPct > 35) issues.push('Deseos altos (objetivo 30%)');
      if (savingsPct < 15) issues.push('Ahorro bajo (objetivo 20%)');
      if (issues.length === 0) setStatus('Saludable (equilibrado)', 'good');
      else if (issues.length === 1) setStatus(issues[0], 'warn');
      else setStatus('Varias áreas por ajustar', 'warn');
    }
  }

  renderCashflowChart() {
    const ctx = document.getElementById('chart-cashflow').getContext('2d');
    if (this.charts.cashflow) this.charts.cashflow.destroy();

    // Build last 6 months list
    const labels = [];
    const incomeData = [];
    const expenseData = [];

    const [y, m] = this.selectedMonth.split('-').map(Number);
    for (let i = 5; i >= 0; i--) {
      const d = new Date(y, m - 1 - i, 1);
      const mStr = this.monthKeyFromDate(d);
      const monthNames = [
        'Ene',
        'Feb',
        'Mar',
        'Abr',
        'May',
        'Jun',
        'Jul',
        'Ago',
        'Sep',
        'Oct',
        'Nov',
        'Dic',
      ];
      labels.push(`${monthNames[d.getMonth()]} ${d.getFullYear().toString().slice(2)}`);

      const mTxs = this.getTransactionsForMonth(mStr);
      const inc = Money.total(
        mTxs.filter((t) => t.type === 'income'),
        (t) => Number(t.amount),
      );
      const exp = Money.total(
        mTxs.filter((t) => t.type === 'expense'),
        (t) => Number(t.amount),
      );

      incomeData.push(inc);
      expenseData.push(exp);
    }

    this.charts.cashflow = new Chart(ctx, {
      type: 'line',
      data: {
        labels: labels,
        datasets: [
          {
            label: 'Ingresos',
            data: incomeData,
            borderColor: '#30D158',
            backgroundColor: 'rgba(48, 209, 88, 0.1)',
            fill: true,
            tension: 0.35,
            borderWidth: 2,
          },
          {
            label: 'Gastos',
            data: expenseData,
            borderColor: '#FF453A',
            backgroundColor: 'rgba(255, 69, 58, 0.1)',
            fill: true,
            tension: 0.35,
            borderWidth: 2,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { labels: { color: '#8E8E93', font: { size: 11 } } },
        },
        scales: {
          x: { grid: { display: false }, ticks: { color: '#8E8E93', font: { size: 10 } } },
          y: {
            grid: { color: 'rgba(255, 255, 255, 0.05)' },
            ticks: { color: '#8E8E93', font: { size: 10 } },
          },
        },
      },
    });
  }

  renderCategoryDonutChart(currentTxs) {
    const ctx = document.getElementById('chart-categories').getContext('2d');
    if (this.charts.categories) this.charts.categories.destroy();

    const expTxs = currentTxs.filter((t) => t.type === 'expense');
    const catTotals = {};

    expTxs.forEach((t) => {
      catTotals[t.category] = Money.add(catTotals[t.category] || 0, t.amount);
    });

    const labels = [];
    const data = [];
    const colors = [];

    Object.keys(catTotals).forEach((catId) => {
      const cat = this.db.categories.find((c) => c.id === catId) || { name: 'Otros', color: '#8E8E93' };
      labels.push(cat.name);
      data.push(catTotals[catId]);
      colors.push(cat.color || '#0A84FF');
    });

    if (data.length === 0) {
      labels.push('Sin gastos');
      data.push(1);
      colors.push('rgba(255,255,255,0.1)');
    }

    this.charts.categories = new Chart(ctx, {
      type: 'doughnut',
      data: {
        labels: labels,
        datasets: [
          {
            data: data,
            backgroundColor: colors,
            borderWidth: 0,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { position: 'bottom', labels: { color: '#8E8E93', font: { size: 10 }, boxWidth: 10 } },
        },
        cutout: '70%',
      },
    });
  }

  renderTransactionsTable() {
    const searchQuery = (document.getElementById('tx-search-input').value || '').toLowerCase();
    const periodSelect = document.getElementById('tx-filter-period');
    const typeFilter = document.getElementById('tx-filter-type').value;
    const catFilter = document.getElementById('tx-filter-category').value;

    // Meses con movimientos, junto a "Mes actual" y "Todos". No se ofrecen meses futuros ni
    // anteriores al primer movimiento propio: las cuotas de préstamos no alargan la lista.
    const currentMonthKey = this.monthKeyFromDate(new Date());
    const ownMonthKeys = this.db.transactions
      .map((t) => String(t.date || '').slice(0, 7))
      .filter((key) => /^\d{4}-(0[1-9]|1[0-2])$/.test(key))
      .sort();
    const earliestMonth =
      ownMonthKeys.length && ownMonthKeys[0] <= currentMonthKey ? ownMonthKeys[0] : currentMonthKey;
    const availableMonths = [
      ...new Set(
        this.getAllTransactions()
          .map((t) => this.monthKeyFromDate(new Date(`${t.date}T12:00:00`)))
          .filter((month) => /^\d{4}-(0[1-9]|1[0-2])$/.test(month) && month >= earliestMonth),
      ),
    ].sort((a, b) => b.localeCompare(a));
    const previousPeriod = periodSelect.value || 'current';
    const monthNames = [
      'Enero',
      'Febrero',
      'Marzo',
      'Abril',
      'Mayo',
      'Junio',
      'Julio',
      'Agosto',
      'Septiembre',
      'Octubre',
      'Noviembre',
      'Diciembre',
    ];
    periodSelect.innerHTML =
      '<option value="current">Mes actual</option><option value="all">Todos los registros</option>';
    availableMonths.forEach((month) => {
      const [year, monthNumber] = month.split('-').map(Number);
      const label = `${monthNames[monthNumber - 1]} ${year}`;
      periodSelect.add(new Option(label, `month:${month}`));
    });
    const validPreviousPeriod =
      previousPeriod === 'current' ||
      previousPeriod === 'all' ||
      availableMonths.some((month) => previousPeriod === `month:${month}`);
    periodSelect.value = validPreviousPeriod ? previousPeriod : 'current';
    const periodFilter = periodSelect.value;
    const accountFilter = $('tx-by-account'),
      previousAccount = accountFilter.value;
    accountFilter.innerHTML =
      '<option value="">Todas las cuentas</option>' + this.accountsSelect(previousAccount);

    // Populate category dropdown filter if empty
    const catSelect = document.getElementById('tx-filter-category');
    if (catSelect.options.length <= 1) {
      catSelect.innerHTML = '<option value="all">Todas las Categorías</option>';
      [...this.db.categories]
        .sort((a, b) => a.name.localeCompare(b.name, 'es', { sensitivity: 'base' }))
        .forEach((c) => {
          catSelect.innerHTML += `<option value="${escapeHTML(c.id)}">${escapeHTML(c.icon)} ${escapeHTML(c.name)}</option>`;
        });
    }

    let txs = this.getAllTransactions().filter(
      (t) => !accountFilter.value || this.accountId(t) === accountFilter.value,
    );

    // Filter by period. Month-specific options are only generated for months with records.
    if (periodFilter === 'current') {
      const currentMonth = this.monthKeyFromDate(new Date());
      txs = txs.filter((t) => this.monthKeyFromDate(new Date(`${t.date}T12:00:00`)) === currentMonth);
    } else if (periodFilter.startsWith('month:')) {
      const targetMonth = periodFilter.slice(6);
      txs = txs.filter((t) => this.monthKeyFromDate(new Date(`${t.date}T12:00:00`)) === targetMonth);
    }

    // Filter search
    if (searchQuery) {
      txs = txs.filter(
        (t) =>
          t.concept.toLowerCase().includes(searchQuery) ||
          (t.notes && t.notes.toLowerCase().includes(searchQuery)),
      );
    }

    // Filter type
    if (typeFilter !== 'all') {
      txs = txs.filter((t) => t.type === typeFilter);
    }

    // Filter category
    if (catFilter !== 'all') {
      txs = txs.filter((t) => t.category === catFilter);
    }

    // Fecha descendente y, para movimientos del mismo día, el último registrado arriba.
    txs.sort(this.getNewestFirstComparator());

    const tbody = document.getElementById('transactions-full-tbody');
    const emptyState = document.getElementById('tx-empty-state');
    tbody.innerHTML = '';

    if (txs.length === 0) {
      emptyState.classList.remove('hidden');
      return;
    }
    emptyState.classList.add('hidden');

    txs.forEach((tx) => {
      const cat = this.db.categories.find((c) => c.id === tx.category) || {
        icon: '🏷️',
        name: 'Sin categoría',
      };
      const recurrenceLabels = { none: 'Única', monthly: 'Mensual', annual: 'Anual' };
      const recurrenceLabel = tx.loanId
        ? 'Préstamo'
        : recurrenceLabels[tx.recurrence] || recurrenceLabels.none;
      const tr = document.createElement('tr');
      tr.className = 'hover:bg-white/5 transition border-b border-white/5';
      tr.innerHTML = `
                        <td class="p-3.5 text-gray-400 font-mono text-[11px]">${escapeHTML(formatDateDisplay(tx.date))}</td>
                        <td class="p-3.5 font-medium text-white">
                            <div>${escapeHTML(tx.concept)}</div><small>${escapeHTML(this.accountName(tx))} · ${this.state(tx)}</small>
                            ${tx.notes ? `<div class="text-[10px] text-gray-500">${escapeHTML(tx.notes)}</div>` : ''}
                        </td>
                        <td class="p-3.5 text-gray-300">
                            <span class="px-2 py-0.5 rounded-md bg-white/10 text-[11px]">
                                ${escapeHTML(cat.icon)} ${escapeHTML(cat.name)}
                            </span>
                        </td>
                        <td class="p-3.5 text-gray-400 text-[11px]">${escapeHTML(recurrenceLabel)}</td>
                        <td class="p-3.5 text-right font-bold ${tx.type === 'income' ? 'text-apple-green' : 'text-white'}">
                            ${tx.type === 'income' ? '+' : '-'}${this.formatCurrency(tx.amount)}
                        </td>
                        <td class="p-3.5 text-center space-x-1">
                            ${
                              tx.loanId
                                ? `
                            <button onclick="app.openLoanFromTransaction('${escapeHTML(tx.loanId)}')" title="Cuota generada por un préstamo. Se gestiona desde Préstamos y financiación." aria-label="Ver el préstamo de esta cuota" class="p-1.5 rounded hover:bg-white/10 text-gray-400 hover:text-white transition">
                                <i class="fa-solid fa-lock text-xs"></i>
                            </button>`
                                : `
                            <button onclick="app.editTransactionModal('${tx.id}')" class="p-1.5 rounded hover:bg-white/10 text-gray-400 hover:text-white transition">
                                <i class="fa-solid fa-pen text-xs"></i>
                            </button>
                            <button onclick="app.deleteTransaction('${tx.id}')" class="p-1.5 rounded hover:bg-white/10 text-gray-400 hover:text-apple-red transition">
                                <i class="fa-solid fa-trash text-xs"></i>
                            </button>`
                            }
                        </td>
                    `;
      tbody.appendChild(tr);
    });
  }

  openTransactionModal(editingTx = null, prefill = null) {
    const container = document.getElementById('modal-container');
    container.classList.remove('hidden');

    const isEdit = !!editingTx;
    const source = editingTx || prefill;
    const initialType = source ? source.type : 'expense';
    const initialCategory = source ? source.category : '';
    const catOptions = this.db.categories
      .filter((c) => c.type === initialType)
      .sort((a, b) => a.name.localeCompare(b.name, 'es', { sensitivity: 'base' }))
      .map(
        (c) =>
          `<option value="${escapeHTML(c.id)}" ${initialCategory === c.id ? 'selected' : ''}>${escapeHTML(c.icon)} ${escapeHTML(c.name)}</option>`,
      )
      .join('');
    const catPlaceholder = this.db.categories.some((c) => c.type === initialType)
      ? '<option value="" disabled>Selecciona una categoría</option>'
      : `<option value="" disabled selected>No hay categorías de ${initialType === 'expense' ? 'gasto' : 'ingreso'}</option>`;
    const today = this.localDateInputValue();

    container.innerHTML = `
                    <div class="glass-panel max-w-md w-full rounded-3xl p-6 shadow-2xl border border-white/10 relative space-y-4">
                        <div class="flex items-center justify-between border-b border-white/10 pb-3">
                            <h3 class="text-sm font-bold text-white">${isEdit ? 'Editar Transacción' : 'Nuevo movimiento'}</h3>
                            <button onclick="app.closeModal()" class="text-gray-400 hover:text-white"><i class="fa-solid fa-xmark"></i></button>
                        </div>

                        <form id="tx-form" onsubmit="app.saveTransaction(event, '${isEdit ? editingTx.id : ''}')" class="space-y-3 text-xs"><div class="studio split"><label>Cuenta<select id="tx-account">${this.accountsSelect(this.db.plus.map[source?.id])}</select></label><label><input id="tx-pending" type="checkbox" ${this.db.plus.pending[source?.id] ? 'checked' : ''}> Pendiente hasta confirmar</label></div>
                            <div>
                                <label class="block text-gray-400 mb-1">Concepto / Descripción</label>
                                <input type="text" id="tx-concept" required placeholder="Ej: Supermercado, Nómina..."
                                    value="${escapeHTML(source ? source.concept : '')}"
                                    class="w-full px-3 py-2 apple-input rounded-xl text-white">
                            </div>

                            <div class="grid grid-cols-2 gap-3">
                                <div>
                                    <label class="block text-gray-400 mb-1">Importe (€)</label>
                                    <input type="number" step="0.01" min="0.01" id="tx-amount" required placeholder="0.00"
                                        value="${source ? source.amount : ''}"
                                        class="w-full px-3 py-2 apple-input rounded-xl text-white font-mono">
                                </div>
                                <div>
                                    <label class="block text-gray-400 mb-1">Tipo</label>
                                    <select id="tx-type" class="w-full px-3 py-2 apple-input rounded-xl text-white">
                                        <option value="expense" ${source && source.type === 'expense' ? 'selected' : ''}>Gasto</option>
                                        <option value="income" ${source && source.type === 'income' ? 'selected' : ''}>Ingreso</option>
                                    </select>
                                </div>
                            </div>

                            <div class="grid grid-cols-2 gap-3">
                                <div>
                                    <label class="block text-gray-400 mb-1">Categoría</label>
                                    <select id="tx-category" required class="w-full px-3 py-2 apple-input rounded-xl text-white">
                                        ${catPlaceholder}${catOptions}
                                    </select>
                                </div>
                                <div>
                                    <label class="block text-gray-400 mb-1">Fecha</label>
                                    <input type="date" id="tx-date" required
                                        value="${escapeHTML(source ? source.date : today)}"
                                        class="w-full px-3 py-2 apple-input rounded-xl text-white">
                                </div>
                            </div>

                            <div class="grid grid-cols-2 gap-3">
                                <div>
                                    <label class="block text-gray-400 mb-1">Recurrencia</label>
                                    <select id="tx-recurrence" class="w-full px-3 py-2 apple-input rounded-xl text-white">
                                        <option value="none">Puntual / Única</option>
                                        <option value="monthly" ${source && source.recurrence === 'monthly' ? 'selected' : ''}>Mensual</option>
                                        <option value="annual" ${source && source.recurrence === 'annual' ? 'selected' : ''}>Anual</option>
                                    </select>
                                </div>
                                <div>
                                    <label class="block text-gray-400 mb-1">Notas (Opcional)</label>
                                    <input type="text" id="tx-notes" placeholder="Detalles extra..."
                                        value="${escapeHTML(source && source.notes ? source.notes : '')}"
                                        class="w-full px-3 py-2 apple-input rounded-xl text-white">
                                </div>
                            </div>

                            <div class="pt-3 flex justify-end gap-2">
                                <button type="button" onclick="app.closeModal()" class="px-4 py-2 rounded-xl bg-white/10 text-gray-300 hover:bg-white/15">Cancelar</button>
                                <button type="submit" class="px-4 py-2 rounded-xl bg-apple-blue hover:bg-blue-600 text-white font-medium">
                                    ${isEdit ? 'Guardar Cambios' : 'Añadir Transacción'}
                                </button>
                            </div>
                        </form>
                    </div>
                `;

    const typeSelect = document.getElementById('tx-type');
    const categorySelect = document.getElementById('tx-category');
    typeSelect.addEventListener('change', () => {
      const selectedType = typeSelect.value;
      const matchingCategories = this.db.categories
        .filter((c) => c.type === selectedType)
        .sort((a, b) => a.name.localeCompare(b.name, 'es', { sensitivity: 'base' }));
      categorySelect.innerHTML = '';
      const placeholder = document.createElement('option');
      placeholder.value = '';
      placeholder.disabled = true;
      placeholder.selected = true;
      placeholder.textContent = matchingCategories.length
        ? 'Selecciona una categoría'
        : `No hay categorías de ${selectedType === 'expense' ? 'gasto' : 'ingreso'}`;
      categorySelect.appendChild(placeholder);
      matchingCategories.forEach((category) => {
        const option = document.createElement('option');
        option.value = category.id;
        option.textContent = `${category.icon} ${category.name}`;
        categorySelect.appendChild(option);
      });
    });
  }

  editTransactionModal(id) {
    const tx = this.db.transactions.find((t) => t.id === id);
    if (tx) this.openTransactionModal(tx);
  }

  async saveTransaction(e, existingId) {
    e.preventDefault();
    const concept = document.getElementById('tx-concept').value.trim();
    const amount = Number(document.getElementById('tx-amount').value);
    const type = document.getElementById('tx-type').value;
    const category = document.getElementById('tx-category').value;
    const date = document.getElementById('tx-date').value;
    const recurrence = document.getElementById('tx-recurrence').value;
    const notes = document.getElementById('tx-notes').value.trim();

    if (!concept || concept.length > 180) {
      this.showToast('Escribe un concepto de hasta 180 caracteres.', 'error');
      return;
    }
    if (!Number.isFinite(amount) || !Number.isSafeInteger(cents(amount)) || cents(amount) <= 0) {
      this.showToast('El importe debe ser un número mayor que cero.', 'error');
      return;
    }
    if (!isValidISODate(date)) {
      this.showToast('Selecciona una fecha válida.', 'error');
      return;
    }
    if (!['income', 'expense'].includes(type) || !['none', 'monthly', 'annual'].includes(recurrence)) {
      this.showToast('Revisa el tipo y la recurrencia del movimiento.', 'error');
      return;
    }
    const selectedCategory = this.db.categories.find((c) => c.id === category);
    if (!selectedCategory || selectedCategory.type !== type) {
      this.showToast(
        `Selecciona una categoría válida para el tipo de ${type === 'expense' ? 'gasto' : 'ingreso'}.`,
        'error',
      );
      return;
    }
    const id = existingId || `tx_${crypto.randomUUID()}`;
    this.db.plus.map[id] = document.getElementById('tx-account').value;
    this.db.plus.pending[id] = document.getElementById('tx-pending').checked;
    const transaction = {
      id,
      concept,
      amount: cents(amount) / 100,
      type,
      category,
      date,
      recurrence,
      notes,
    };
    const idx = this.db.transactions.findIndex((t) => t.id === id);
    if (idx >= 0) this.db.transactions[idx] = transaction;
    else this.db.transactions.push(transaction);

    this.closeModal();
    this.renderAll();
    await this.saveData();
  }

  deleteTransaction(id) {
    const transaction = this.db.transactions.find((t) => t.id === id);
    if (!transaction) return;

    const confirmed = confirm(
      `¿Quieres eliminar esta transacción?\n\n` +
        `Concepto: ${transaction.concept}\n` +
        `Fecha: ${transaction.date}\n` +
        `Importe: ${this.formatCurrency(transaction.amount)}\n\n` +
        `Puedes recuperarla en Copias y papelera.`,
    );
    if (!confirmed) return;

    this.db.plus.trash.unshift(transaction);
    this.db.transactions = this.db.transactions.filter((t) => t.id !== id);
    this.showToast('Enviada a la papelera', 'info');
    this.saveData();
    this.renderAll();
  }

  closeModal() {
    const container = document.getElementById('modal-container');
    container.classList.add('hidden');
    container.innerHTML = '';
  }

  exportTransactionsCSV() {
    if (!confirm('El CSV contiene información sin cifrar. ¿Continuar?')) return;
    const csvCell = (value) => {
      let text = String(value ?? '');
      // Prevent spreadsheet formula execution in Excel/LibreOffice.
      if (/^[\s]*[=+@\-\t\r]/.test(text)) text = `'${text}`;
      return `"${text.replace(/"/g, '""')}"`;
    };
    let csv = 'ID,Fecha,Concepto,Importe,Tipo,Categoría,Notas,Cuenta,Estado,Recurrencia\n';
    this.getAllTransactions().forEach((t) => {
      const cat = this.db.categories.find((c) => c.id === t.category);
      csv +=
        [
          t.id,
          t.date,
          t.concept,
          t.amount,
          t.type,
          cat ? cat.name : '',
          t.notes || '',
          this.accountName(t),
          this.state(t),
          (t.loanId
            ? 'Préstamo'
            : { none: 'Única', monthly: 'Mensual', annual: 'Anual' }[t.recurrence]) || 'Única',
        ]
          .map(csvCell)
          .join(',') + '\n';
    });
    this.downloadStringAsFile(csv, 'transacciones_finanzas.csv');
    this.showToast('Exportado en formato CSV', 'success');
  }

  renderCategoriesGrid() {
    const grid = document.getElementById('categories-grid');
    grid.innerHTML = '';

    const currentTxs = this.getTransactionsForMonth(this.selectedMonth);

    this.db.categories.forEach((cat) => {
      const spent = Money.total(
        currentTxs.filter((t) => t.category === cat.id && t.type === 'expense'),
        (t) => Number(t.amount),
      );

      const budget = Number(cat.budget) || 0;
      const pct = budget > 0 ? (spent / budget) * 100 : 0;

      let statusColor = 'bg-apple-green';
      if (pct >= 80 && pct <= 100) statusColor = 'bg-apple-orange';
      else if (pct > 100) statusColor = 'bg-apple-red';

      const card = document.createElement('div');
      card.className =
        'glass-panel p-4 rounded-2xl border border-white/10 space-y-3 flex flex-col justify-between';
      card.innerHTML = `
                        <div class="flex items-center justify-between">
                            <div class="flex items-center gap-2.5">
                                <div class="w-9 h-9 rounded-xl flex items-center justify-center text-lg bg-white/10" style="border-left: 3px solid ${cat.color}">
                                    ${escapeHTML(cat.icon)}
                                </div>
                                <div>
                                    <h4 class="text-xs font-bold text-white">${escapeHTML(cat.name)}</h4>
                                    <span class="text-[10px] text-gray-400 uppercase tracking-wider">${cat.type === 'expense' ? 'Gasto' : 'Ingreso'}</span>
                                </div>
                            </div>
                            <button onclick="app.editCategoryModal('${cat.id}')" class="text-gray-400 hover:text-white p-1">
                                <i class="fa-solid fa-ellipsis-vertical"></i>
                            </button>
                        </div>

                        ${
                          cat.type === 'expense'
                            ? budget > 0
                              ? `
                            <div class="space-y-1 pt-1">
                                <div class="flex justify-between text-xs">
                                    <span class="text-gray-400">Gastado: <strong class="text-white">${this.formatCurrency(spent)}</strong></span>
                                    <span class="text-gray-400">Meta: <strong class="text-white">${this.formatCurrency(budget)}</strong></span>
                                </div>
                                <div class="w-full h-2 rounded-full bg-white/10 overflow-hidden">
                                    <div class="h-full ${statusColor} transition-all duration-500" style="width: ${Math.min(100, pct)}%"></div>
                                </div>
                                <div class="text-[10px] text-right font-medium ${pct > 100 ? 'text-apple-red' : 'text-gray-400'}">${pct.toFixed(0)}% ejecutado</div>
                            </div>
                        `
                              : `
                            <div class="pt-1 text-xs text-gray-400">Gastado: <strong class="text-white">${this.formatCurrency(spent)}</strong></div>
                        `
                            : `
                            <div class="text-xs text-gray-400 pt-2">Categoría destinada a registro de ingresos</div>
                        `
                        }
                    `;
      grid.appendChild(card);
    });
  }

  // ---------- Página y formulario de préstamos ----------
  renderLoansTab() {
    const list = document.getElementById('loans-list');
    const empty = document.getElementById('loans-empty');
    if (!list || !empty) return;
    if (!this.expandedLoans) this.expandedLoans = new Set();
    const fmt = (value) => this.formatCurrency(value);
    const setText = (id, text) => {
      const el = document.getElementById(id);
      if (el) el.textContent = text;
    };
    const setTone = (id, tone) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.classList.remove('text-white', 'text-apple-green', 'text-apple-orange', 'text-apple-red');
      el.classList.add(tone);
    };

    const loans = this.db.loans || [];
    const todayISO = this.localDateInputValue();
    const monthKey = this.monthKeyFromDate(new Date());
    const entries = loans.map((loan) => ({ loan, stats: this.getLoanStats(loan, todayISO) }));

    // ----- Resumen -----
    const monthTxs = this.getLoanTransactions().filter(
      (t) => t.installment > 0 && t.date.startsWith(monthKey),
    );
    const monthTotal = Money.total(monthTxs, (t) => t.amount);
    const monthCount = new Set(monthTxs.map((t) => t.loanId)).size;
    setText('loans-month-total', loans.length ? fmt(monthTotal) : '—');
    setText(
      'loans-month-note',
      monthCount
        ? `${monthCount} ${monthCount === 1 ? 'préstamo' : 'préstamos'} con cuota en ${this.monthLabelLong(monthKey)}.`
        : loans.length
          ? `Sin cuotas en ${this.monthLabelLong(monthKey)}.`
          : 'Sin préstamos registrados.',
    );

    const remainingTotal = Money.total(entries, (entry) => entry.stats.remainingAmount);
    const activeCount = entries.filter(
      (entry) => entry.stats.status === 'active' || entry.stats.status === 'upcoming',
    ).length;
    setText('loans-remaining', loans.length ? fmt(remainingTotal) : '—');
    const contractedTotal = Money.total(loans, (loan) => this.getLoanTotal(loan).total);
    setText(
      'loans-remaining-note',
      loans.length
        ? `${activeCount} ${activeCount === 1 ? 'préstamo vigente' : 'préstamos vigentes'} · ${fmt(contractedTotal)} en total.`
        : 'Suma de las cuotas que quedan por pagar.',
    );

    const nextEntry = entries
      .filter((entry) => entry.stats.next)
      .map((entry) => ({ ...entry.stats.next, loan: entry.loan }))
      .sort((a, b) => a.date.localeCompare(b.date))[0];
    setText('loans-next', nextEntry ? formatDateDisplay(nextEntry.date) : '—');
    setText(
      'loans-next-note',
      nextEntry
        ? `${nextEntry.loan.name}: ${fmt(nextEntry.amount)} (cuota ${nextEntry.number}/${nextEntry.loan.installments}).`
        : 'No hay cuotas pendientes.',
    );

    const monthIncome = Money.total(
      this.getTransactionsForMonth(monthKey).filter((t) => t.type === 'income'),
      (t) => Number(t.amount),
    );
    // Importe mensual equivalente de las cuotas (las no mensuales se prorratean), igual que en Análisis y en el asistente.
    const ratioSeries = this.getLoanSeries(new Date());
    const debtMonthly = Money.total(ratioSeries, (item) => item.monthlyAmount);
    const ratioProrated = ratioSeries.filter((item) => item.periodMonths > 1);
    this.setProrationNotice('loans-ratio-proration', {
      mode: 'prorated',
      type: 'expense',
      monthly: Money.total(ratioProrated, (item) => item.monthlyAmount),
      count: ratioProrated.length,
    });
    if (debtMonthly > 0 && monthIncome > 0) {
      const ratio = (debtMonthly / monthIncome) * 100;
      setText('loans-ratio', `${ratio.toFixed(0)}%`);
      setTone(
        'loans-ratio',
        ratio > 35 ? 'text-apple-red' : ratio > 30 ? 'text-apple-orange' : 'text-apple-green',
      );
      setText(
        'loans-ratio-note',
        `${ratio > 35 ? 'Elevado' : ratio > 30 ? 'En el límite' : 'Saludable'}: cuotas frente a los ingresos de ${this.monthLabelLong(monthKey)}. Referencia orientativa: máximo 35%.`,
      );
    } else {
      setText('loans-ratio', '—');
      setTone('loans-ratio', 'text-white');
      setText(
        'loans-ratio-note',
        debtMonthly > 0
          ? `Sin ingresos registrados en ${this.monthLabelLong(monthKey)}.`
          : 'Sin cuotas este mes.',
      );
    }

    // ----- Tarjetas -----
    list.innerHTML = '';
    empty.classList.toggle('hidden', loans.length > 0);
    const types = this.getLoanTypes();
    const frequencies = this.getLoanFrequencies();
    entries.forEach(({ loan, stats }) => {
      const cat = this.db.categories.find((c) => c.id === loan.category);
      const type = types[loan.type] || types.other;
      const expanded = this.expandedLoans.has(loan.id);
      const statusMap = {
        active: ['Activo', 'bg-apple-green/20 text-apple-green'],
        upcoming: [
          `Empieza el ${formatDateDisplay(loan.firstPaymentDate)}`,
          'bg-apple-blue/20 text-apple-blue',
        ],
        settled: [
          `Liquidado el ${formatDateDisplay(loan.settledOn)}`,
          'bg-apple-green/20 text-apple-green',
        ],
        finished: ['Finalizado', 'bg-white/10 text-gray-400'],
        cancelled: ['Cancelado', 'bg-white/10 text-gray-400'],
      };
      const [statusText, statusTone] = statusMap[stats.status];
      const pct = Math.round(stats.progress * 100);
      const facts = [
        [
          'Cuota',
          `${fmt(loan.installmentAmount + (loan.extraPerInstallment || 0))} · ${(frequencies[loan.frequency] || 'Mensual').toLowerCase()}`,
        ],
        ['Pagadas', `${stats.paid.length} de ${stats.schedule.length}`],
        ['Pendiente', fmt(stats.remainingAmount)],
        ['Última cuota', formatDateDisplay(stats.lastDate)],
      ];
      if (loan.interestRate > 0 || loan.apr > 0) {
        facts.push([
          'TIN / TAE',
          `${loan.interestRate > 0 ? loan.interestRate + '%' : '—'} / ${loan.apr > 0 ? loan.apr + '%' : '—'}`,
        ]);
      }
      if (stats.interest !== null) facts.push(['Intereses estimados', fmt(stats.interest)]);
      if (loan.openingFee > 0) facts.push(['Comisión de apertura', fmt(loan.openingFee)]);

      const totals = this.getLoanTotal(loan);
      const totalNote =
        totals.source === 'declared'
          ? Math.abs(totals.declared - totals.computed) > 0.01
            ? `Indicado por ti. Según las cuotas: ${fmt(totals.computed)}.`
            : 'Indicado por ti.'
          : `Calculado: ${totals.description}.`;
      const settlement = this.getLoanSettlement(loan, todayISO);
      if (totals.downPayment > 0) {
        const downDate = loan.downPaymentDate || loan.startDate || loan.firstPaymentDate;
        facts.unshift(
          ['Financiado (cuotas)', fmt(totals.total), totalNote, false, true],
          [
            'Coste total con entrada',
            fmt(totals.totalCost),
            `Entrada ${fmt(totals.downPayment)} + financiado ${fmt(totals.total)}.`,
            false,
            true,
          ],
          [
            'Entrada',
            fmt(totals.downPayment),
            `${formatDateDisplay(downDate)}${loan.registerDownPayment === false ? ' · no registrada como gasto' : ''}`,
          ],
        );
      } else {
        facts.unshift(['Importe total del préstamo', fmt(totals.total), totalNote, true, true]);
      }
      if (settlement) {
        facts.unshift(
          [
            settlement.done ? 'Coste real total' : 'Coste real total (previsto)',
            fmt(settlement.realCost),
            'Entrada + cuotas pagadas + comisión de apertura + liquidación + comisión de cancelación.',
            true,
            true,
          ],
          [
            settlement.done ? 'Liquidación' : 'Liquidación prevista',
            fmt(settlement.amount),
            `${formatDateDisplay(settlement.date)}${settlement.fee > 0 ? ` · + ${fmt(settlement.fee)} de comisión` : ''}${loan.registerSettlement === false ? ' · no registrada como gasto' : ''}`,
          ],
          [
            settlement.savings >= 0
              ? 'Ahorro frente a las cuotas pendientes'
              : 'Sobrecoste frente a las cuotas pendientes',
            fmt(Math.abs(settlement.savings)),
            `${settlement.avoidedCount} ${settlement.avoidedCount === 1 ? 'cuota evitada' : 'cuotas evitadas'} (${fmt(settlement.avoidedAmount)}).`,
          ],
        );
      }

      let scheduleHtml = '';
      if (expanded) {
        let balance = stats.scheduledTotal;
        const allRows =
          loan.settledOn || loan.cancelledOn
            ? this.getLoanSchedule({ ...loan, settledOn: '', cancelledOn: '' })
            : stats.schedule;
        const rows = allRows
          .map((item) => {
            if (item.number > stats.schedule.length)
              return `<tr><td class="p-2">${item.number}</td><td class="p-2">${formatDateDisplay(item.date)}</td><td class="p-2 text-right">—</td><td class="p-2 text-right">Cancelada</td><td class="p-2 text-right">—</td></tr>`;
            balance = Money.add(balance, -item.amount);
            const isPaid = this.paid(loan, item, todayISO);
            return `<tr class="hover:bg-white/5">
                                <td class="p-2 text-gray-400">${item.number}</td>
                                <td class="p-2 text-gray-300 whitespace-nowrap">${escapeHTML(formatDateDisplay(item.date))}</td>
                                <td class="p-2 text-right font-mono text-white">${fmt(item.amount)}</td>
                                <td class="p-2 text-right"><span class="px-1.5 py-0.5 rounded text-[10px] ${isPaid ? 'bg-apple-green/20 text-apple-green' : 'bg-white/10 text-gray-400'}"><button onclick="app.mark('${loan.id}',${item.number})">${isPaid ? 'Pagada' : item.date > todayISO ? 'Programada' : item.date < todayISO ? 'Vencida' : 'Pendiente'} ✎</button></span></td>
                                <td class="p-2 text-right font-mono text-gray-400">${fmt(Math.max(0, balance))}</td>
                            </tr>`;
          })
          .join('');
        scheduleHtml = `
                            <div class="loan-schedule rounded-xl border border-white/10" id="loan-schedule-${escapeHTML(loan.id)}">
                                <table class="w-full text-left text-xs">
                                    <thead class="bg-white/5 text-gray-400 uppercase text-[10px]">
                                        <tr><th class="p-2">Nº</th><th class="p-2">Fecha</th><th class="p-2 text-right">Importe</th><th class="p-2 text-right">Estado</th><th class="p-2 text-right">Pendiente tras la cuota</th></tr>
                                    </thead>
                                    <tbody class="divide-y divide-white/5">${rows}</tbody>
                                </table>
                            </div>`;
      }

      const card = document.createElement('div');
      card.className = 'glass-panel p-5 rounded-2xl border border-white/10 space-y-4';
      card.innerHTML = `
                        <div class="flex items-start justify-between gap-3">
                            <div class="flex items-center gap-3 min-w-0">
                                <div class="w-10 h-10 rounded-xl bg-apple-purple/20 text-apple-purple flex items-center justify-center shrink-0"><i class="fa-solid ${type.icon}" aria-hidden="true"></i></div>
                                <div class="min-w-0">
                                    <div class="text-sm font-semibold text-white truncate">${escapeHTML(loan.name)}</div>
                                    <div class="text-[11px] text-gray-400 truncate">${escapeHTML(type.label)}${loan.lender ? ' · ' + escapeHTML(loan.lender) : ''}${cat ? ' · ' + escapeHTML(cat.icon) + ' ' + escapeHTML(cat.name) : ''}</div>
                                </div>
                            </div>
                            <span class="px-2 py-0.5 rounded text-[11px] font-medium whitespace-nowrap ${statusTone}">${escapeHTML(statusText)}</span>
                        </div>
                        <div>
                            <div class="flex justify-between text-[11px] text-gray-400 mb-1"><span>Progreso</span><span>${pct}%</span></div>
                            <div class="w-full h-1.5 rounded-full bg-white/10 overflow-hidden" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}" aria-label="Progreso de ${escapeHTML(loan.name)}">
                                <div class="h-full rounded-full bg-apple-purple" style="width: ${pct}%"></div>
                            </div>
                        </div>
                        <dl class="grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
                            ${facts.map(([label, value, note, wide, big]) => `<div class="${wide ? 'col-span-2' : ''}"><dt class="text-[11px] text-gray-500">${escapeHTML(label)}</dt><dd class="text-white ${big ? 'text-base font-bold' : 'font-medium'}">${escapeHTML(value)}</dd>${note ? `<div class="text-[11px] text-gray-500">${escapeHTML(note)}</div>` : ''}</div>`).join('')}
                        </dl>
                        ${loan.notes ? `<p class="text-[11px] text-gray-500">${escapeHTML(loan.notes)}</p>` : ''}
                        ${scheduleHtml}
                        <div class="flex flex-wrap items-center justify-end gap-2 pt-1">
                            <button type="button" onclick="app.toggleLoanSchedule('${escapeHTML(loan.id)}')" aria-expanded="${expanded}" class="px-3 py-1.5 rounded-lg bg-white/10 text-gray-300 hover:bg-white/15 text-xs transition"><i class="fa-solid ${expanded ? 'fa-chevron-up' : 'fa-list-ol'} mr-1.5" aria-hidden="true"></i>${expanded ? 'Ocultar calendario' : 'Ver calendario'}</button>
                            ${
                              loan.settledOn
                                ? `
                            <button type="button" onclick="app.openSettleLoanModal('${escapeHTML(loan.id)}')" class="px-3 py-1.5 rounded-lg bg-white/10 text-gray-300 hover:bg-white/15 text-xs transition"><i class="fa-solid fa-flag-checkered mr-1.5" aria-hidden="true"></i>Editar liquidación</button>
                            <button type="button" onclick="app.reopenLoan('${escapeHTML(loan.id)}')" class="px-3 py-1.5 rounded-lg bg-white/10 text-gray-300 hover:bg-white/15 text-xs transition"><i class="fa-solid fa-rotate-left mr-1.5" aria-hidden="true"></i>Reabrir préstamo</button>`
                                : stats.status === 'active' || stats.status === 'upcoming'
                                  ? `
                            <button type="button" onclick="app.openSettleLoanModal('${escapeHTML(loan.id)}')" class="px-3 py-1.5 rounded-lg bg-apple-green/15 text-apple-green hover:bg-apple-green/25 text-xs transition"><i class="fa-solid fa-flag-checkered mr-1.5" aria-hidden="true"></i>Liquidar</button>`
                                  : ''
                            }
                            <button type="button" onclick="app.openLoanModal('${escapeHTML(loan.id)}')" class="px-3 py-1.5 rounded-lg bg-white/10 text-gray-300 hover:bg-white/15 text-xs transition"><i class="fa-solid fa-pen mr-1.5" aria-hidden="true"></i>Editar</button>
                            <button type="button" onclick="app.deleteLoan('${escapeHTML(loan.id)}')" class="px-3 py-1.5 rounded-lg bg-apple-red/15 text-apple-red hover:bg-apple-red/25 text-xs transition"><i class="fa-solid fa-trash mr-1.5" aria-hidden="true"></i>Eliminar</button>
                        </div>
                    `;
      list.appendChild(card);
    });
  }

  toggleLoanSchedule(id) {
    if (!this.expandedLoans) this.expandedLoans = new Set();
    if (this.expandedLoans.has(id)) this.expandedLoans.delete(id);
    else this.expandedLoans.add(id);
    this.renderLoansTab();
  }

  openLoanFromTransaction(loanId) {
    if (!this.expandedLoans) this.expandedLoans = new Set();
    this.expandedLoans.add(loanId);
    this.switchTab('loans');
  }

  openLoanModal(loanOrId = null) {
    const existing =
      typeof loanOrId === 'string' ? (this.db.loans || []).find((l) => l.id === loanOrId) : loanOrId;
    if (typeof loanOrId === 'string' && !existing) return;
    const isEdit = !!existing;
    const loan = existing || {};
    const container = document.getElementById('modal-container');
    container.classList.remove('hidden');
    const text = (value) => escapeHTML(String(value ?? ''));
    const money = (value) => (value ? escapeHTML(String(value)) : '');
    const today = this.localDateInputValue();

    const expenseCategories = this.db.categories
      .filter((c) => c.type === 'expense')
      .sort((a, b) => a.name.localeCompare(b.name, 'es', { sensitivity: 'base' }));
    const loansCategory =
      expenseCategories.find((c) => c.id === 'cat_prestamos') ||
      expenseCategories.find((c) => /pr[ée]stamo|financiaci/i.test(c.name));
    const selectedCategory = isEdit ? loan.category : loansCategory ? loansCategory.id : '__new_loans';
    const categoryOptions = expenseCategories
      .map(
        (c) =>
          `<option value="${text(c.id)}" ${selectedCategory === c.id ? 'selected' : ''}>${text(c.icon)} ${text(c.name)}</option>`,
      )
      .join('');
    const createOption = loansCategory
      ? ''
      : `<option value="__new_loans" ${selectedCategory === '__new_loans' ? 'selected' : ''}>➕ Crear categoría «Préstamos y Financiación»</option>`;
    const typeOptions = Object.entries(this.getLoanTypes())
      .map(
        ([key, info]) =>
          `<option value="${key}" ${(loan.type || 'personal') === key ? 'selected' : ''}>${text(info.label)}</option>`,
      )
      .join('');
    const frequencyOptions = Object.entries(this.getLoanFrequencies())
      .map(
        ([key, label]) =>
          `<option value="${key}" ${Number(loan.frequency || 1) === Number(key) ? 'selected' : ''}>${text(label)}</option>`,
      )
      .join('');
    const input = 'w-full px-3 py-2 apple-input rounded-xl text-white';
    const mono = `${input} font-mono`;
    const label = 'block text-gray-400 mb-1';

    container.innerHTML = `
                    <div class="glass-panel max-w-2xl w-full rounded-3xl p-6 shadow-2xl border border-white/10 relative space-y-4 max-h-[90vh] overflow-y-auto" role="dialog" aria-modal="true" aria-label="${isEdit ? 'Editar préstamo' : 'Nuevo préstamo'}">
                        <div class="flex items-center justify-between border-b border-white/10 pb-3">
                            <h3 class="text-sm font-bold text-white">${isEdit ? 'Editar préstamo' : 'Nuevo préstamo o financiación'}</h3>
                            <button type="button" onclick="app.closeModal()" aria-label="Cerrar" class="text-gray-400 hover:text-white"><i class="fa-solid fa-xmark"></i></button>
                        </div>

                        <form id="loan-form" onsubmit="app.saveLoan(event, '${isEdit ? text(loan.id) : ''}')" oninput="app.updateLoanFormSummary()" onchange="app.updateLoanFormSummary()" class="space-y-4 text-xs">
                            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div><label class="${label}" for="loan-name">Nombre *</label>
                                    <input type="text" id="loan-name" required maxlength="100" placeholder="Ej: Préstamo coche" value="${text(loan.name)}" class="${input}"></div>
                                <div><label class="${label}" for="loan-lender">Entidad o acreedor</label>
                                    <input type="text" id="loan-lender" maxlength="100" placeholder="Ej: Banco, financiera..." value="${text(loan.lender)}" class="${input}"></div>
                                <div><label class="${label}" for="loan-type">Tipo</label>
                                    <select id="loan-type" class="${input}">${typeOptions}</select></div>
                                <div><label class="${label}" for="loan-category">Categoría de gasto *</label>
                                    <select id="loan-category" required class="${input}">${categoryOptions}${createOption}</select></div>
                            </div>

                            <fieldset class="space-y-3">
                                <legend class="text-[11px] uppercase tracking-wider text-gray-500 mb-1">Fechas y cuotas</legend>
                                <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    <div><label class="${label}" for="loan-start">Fecha de inicio o firma</label>
                                        <input type="date" id="loan-start" value="${text(loan.startDate)}" class="${input}"></div>
                                    <div><label class="${label}" for="loan-first">Fecha de la primera cuota *</label>
                                        <input type="date" id="loan-first" required value="${text(loan.firstPaymentDate || today)}" class="${input}"></div>
                                    <div><label class="${label}" for="loan-frequency">Periodicidad de las cuotas</label>
                                        <select id="loan-frequency" class="${input}">${frequencyOptions}</select></div>
                                    <div><label class="${label}" for="loan-installments">Número de cuotas *</label>
                                        <input type="number" id="loan-installments" required min="1" max="600" step="1" placeholder="Ej: 36" value="${text(loan.installments)}" class="${mono}"></div>
                                    <div><label class="${label}" for="loan-amount">Importe de la cuota (€) *</label>
                                        <input type="number" id="loan-amount" min="0" step="0.01" placeholder="Ej: 285.50" value="${money(loan.installmentAmount)}" class="${mono}"></div>
                                    <div><label class="${label}" for="loan-last-amount">Importe de la última cuota (€)</label>
                                        <input type="number" id="loan-last-amount" min="0" step="0.01" placeholder="Si es distinta a las demás" value="${money(loan.lastInstallmentAmount)}" class="${mono}"></div>
                                </div>
                            </fieldset>

                            <fieldset class="space-y-3">
                                <legend class="text-[11px] uppercase tracking-wider text-gray-500 mb-1">Importes y coste</legend>
                                <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    <div><label class="${label}" for="loan-principal">Capital solicitado (€)</label>
                                        <input type="number" id="loan-principal" min="0" step="0.01" value="${money(loan.principal)}" class="${mono}"></div>
                                    <div><label class="${label}" for="loan-total">Importe total a devolver (€)</label>
                                        <input type="number" id="loan-total" min="0" step="0.01" value="${money(loan.totalAmount)}" class="${mono}"></div>
                                    <div><label class="${label}" for="loan-rate">TIN (%)</label>
                                        <input type="number" id="loan-rate" min="0" max="100" step="0.001" value="${money(loan.interestRate)}" class="${mono}"></div>
                                    <div><label class="${label}" for="loan-apr">TAE (%)</label>
                                        <input type="number" id="loan-apr" min="0" max="100" step="0.001" value="${money(loan.apr)}" class="${mono}"></div>
                                    <div><label class="${label}" for="loan-fee">Comisión de apertura (€)</label>
                                        <input type="number" id="loan-fee" min="0" step="0.01" value="${money(loan.openingFee)}" class="${mono}"></div>
                                    <div><label class="${label}" for="loan-extra">Seguro u otros gastos por cuota (€)</label>
                                        <input type="number" id="loan-extra" min="0" step="0.01" value="${money(loan.extraPerInstallment)}" class="${mono}"></div>
                                    <div><label class="${label}" for="loan-down">Entrada o pago inicial (€)</label>
                                        <input type="number" id="loan-down" min="0" step="0.01" placeholder="Lo que pagas al contado" value="${money(loan.downPayment)}" class="${mono}"></div>
                                    <div><label class="${label}" for="loan-down-date">Fecha de la entrada</label>
                                        <input type="date" id="loan-down-date" value="${text(loan.downPaymentDate)}" class="${input}">
                                        <div class="text-[11px] text-gray-500 mt-1">Si la dejas vacía, se usa la fecha de inicio o la de la primera cuota.</div></div>
                                </div>
                            </fieldset>

                            <fieldset class="space-y-3">
                                <legend class="text-[11px] uppercase tracking-wider text-gray-500 mb-1">Otras opciones</legend>
                                <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    <div><label class="${label}" for="loan-cancel">Fin anticipado sin registrar pago (fecha)</label>
                                        <input type="date" id="loan-cancel" value="${text(loan.cancelledOn)}" class="${input}">
                                        <div class="text-[11px] text-gray-500 mt-1">Para cuando ya lo liquidaste y apuntaste el pago a mano. Para registrar la liquidación, usa el botón «Liquidar» de su tarjeta.</div></div>
                                    <div><label class="${label}" for="loan-notes">Notas</label>
                                        <input type="text" id="loan-notes" maxlength="1000" placeholder="Detalles extra..." value="${text(loan.notes)}" class="${input}"></div>
                                </div>
                                <label class="flex items-start gap-2 text-gray-300 cursor-pointer">
                                    <input type="checkbox" id="loan-include-past" ${loan.includePast === false ? '' : 'checked'} class="mt-0.5">
                                    <span>Registrar también las cuotas anteriores al mes actual. Desmárcalo si ya las apuntaste a mano, para no duplicarlas.</span>
                                </label>
                                <label class="flex items-start gap-2 text-gray-300 cursor-pointer">
                                    <input type="checkbox" id="loan-register-down" ${loan.registerDownPayment === false ? '' : 'checked'} class="mt-0.5">
                                    <span>Registrar la entrada como gasto. Desmárcalo si ya la apuntaste a mano en Transacciones.</span>
                                </label>
                            </fieldset>

                            <div id="loan-summary" class="p-3 rounded-xl bg-white/5 border border-white/10 text-gray-300 space-y-1" aria-live="polite"></div>

                            <div class="pt-1 flex justify-end gap-2">
                                <button type="button" onclick="app.closeModal()" class="px-4 py-2 rounded-xl bg-white/10 text-gray-300 hover:bg-white/15">Cancelar</button>
                                <button type="submit" class="px-4 py-2 rounded-xl bg-apple-blue hover:bg-blue-600 text-white font-medium">${isEdit ? 'Guardar cambios' : 'Añadir préstamo'}</button>
                            </div>
                        </form>
                    </div>
                `;
    this.updateLoanFormSummary();
  }

  // ---------- Liquidación de un préstamo ----------
  openSettleLoanModal(id) {
    const loan = (this.db.loans || []).find((l) => l.id === id);
    if (!loan) return;
    this._settleLoanId = id;
    const container = document.getElementById('modal-container');
    container.classList.remove('hidden');
    const text = (value) => escapeHTML(String(value ?? ''));
    const editing = !!loan.settledOn;
    const date = editing ? loan.settledOn : this.localDateInputValue();
    const effective = this.getLoanSchedule({ ...loan, settledOn: '' });
    const pending = Money.total(
      effective.filter((item) => item.date > date),
      (item) => item.amount,
    );
    const amount = editing ? loan.settlementAmount : pending;
    const input = 'w-full px-3 py-2 apple-input rounded-xl text-white';
    const label = 'block text-gray-400 mb-1';
    container.innerHTML = `
                    <div class="glass-panel max-w-md w-full rounded-3xl p-6 shadow-2xl border border-white/10 relative space-y-4 max-h-[90vh] overflow-y-auto" role="dialog" aria-modal="true" aria-label="Liquidar préstamo">
                        <div class="flex items-center justify-between border-b border-white/10 pb-3">
                            <h3 class="text-sm font-bold text-white">${editing ? 'Editar liquidación' : 'Liquidar'}: ${text(loan.name)}</h3>
                            <button type="button" onclick="app.closeModal()" aria-label="Cerrar" class="text-gray-400 hover:text-white"><i class="fa-solid fa-xmark"></i></button>
                        </div>
                        <form id="settle-form" onsubmit="app.saveLoanSettlement(event)" oninput="app.updateSettleSummary(event)" onchange="app.updateSettleSummary(event)" class="space-y-3 text-xs">
                            <div><label class="${label}" for="settle-date">Fecha de liquidación *</label>
                                <input type="date" id="settle-date" required value="${text(date)}" class="${input}"></div>
                            <div><label class="${label}" for="settle-amount">Importe pagado para liquidar (€) *</label>
                                <input type="number" id="settle-amount" required min="0" step="0.01" value="${text(amount)}" data-auto="${editing ? '0' : '1'}" class="${input} font-mono">
                                <div class="text-[11px] text-gray-500 mt-1">Viene rellenado con las cuotas que quedaban por pagar. Cámbialo por lo que pagaste en realidad.</div></div>
                            <div><label class="${label}" for="settle-fee">Comisión por cancelación anticipada (€)</label>
                                <input type="number" id="settle-fee" min="0" step="0.01" value="${loan.settlementFee ? text(loan.settlementFee) : ''}" class="${input} font-mono"></div>
                            <label class="flex items-start gap-2 text-gray-300 cursor-pointer">
                                <input type="checkbox" id="settle-register" ${loan.registerSettlement === false ? '' : 'checked'} class="mt-0.5">
                                <span>Registrar la liquidación como gasto. Desmárcalo si ya la apuntaste a mano en Transacciones.</span>
                            </label>
                            <div id="settle-summary" class="p-3 rounded-xl bg-white/5 border border-white/10 text-gray-300 space-y-1" aria-live="polite"></div>
                            <div class="pt-1 flex justify-end gap-2">
                                <button type="button" onclick="app.closeModal()" class="px-4 py-2 rounded-xl bg-white/10 text-gray-300 hover:bg-white/15">Cancelar</button>
                                <button type="submit" class="px-4 py-2 rounded-xl bg-apple-green hover:bg-green-600 text-white font-medium">${editing ? 'Guardar liquidación' : 'Liquidar préstamo'}</button>
                            </div>
                        </form>
                    </div>
                `;
    this.updateSettleSummary();
  }

  updateSettleSummary(event) {
    const loan = (this.db.loans || []).find((l) => l.id === this._settleLoanId);
    const box = document.getElementById('settle-summary');
    if (!loan || !box) return;
    const dateInput = document.getElementById('settle-date');
    const amountInput = document.getElementById('settle-amount');
    const feeInput = document.getElementById('settle-fee');
    const date = dateInput.value;
    const effective = this.getLoanSchedule({ ...loan, settledOn: '' });
    const avoided = isValidISODate(date) ? effective.filter((item) => item.date > date) : [];
    const avoidedAmount = Money.total(avoided, (item) => item.amount);
    const targetId = event && event.target ? event.target.id : '';
    if (targetId === 'settle-amount') amountInput.dataset.auto = '0';
    else if (targetId === 'settle-date' && amountInput.dataset.auto !== '0')
      amountInput.value = String(avoidedAmount);
    if (!isValidISODate(date)) {
      box.innerHTML =
        '<div class="text-gray-400">Indica la fecha de liquidación para ver el resumen.</div>';
      return;
    }
    const amount = Number(amountInput.value) || 0;
    const fee = Number(feeInput.value) || 0;
    const savings = Money.add(avoidedAmount, -amount, -fee);
    const lines = [];
    lines.push(
      `<div>El préstamo finaliza el <span class="text-white font-medium">${escapeHTML(formatDateDisplay(date))}</span>: ${avoided.length === 0 ? 'no quedan cuotas posteriores.' : `dejarán de registrarse ${avoided.length} ${avoided.length === 1 ? 'cuota' : 'cuotas'} (${this.formatCurrency(avoidedAmount)}).`}</div>`,
    );
    lines.push(
      `<div><span class="text-gray-500">${savings >= 0 ? 'Ahorro estimado' : 'Sobrecoste'}:</span> <span class="${savings >= 0 ? 'text-apple-green' : 'text-apple-orange'} font-medium">${this.formatCurrency(Math.abs(savings))}</span> frente a pagar las cuotas pendientes.</div>`,
    );
    box.innerHTML = lines.join('');
  }

  async saveLoanSettlement(e) {
    e.preventDefault();
    const loan = (this.db.loans || []).find((l) => l.id === this._settleLoanId);
    if (!loan) return;
    const date = document.getElementById('settle-date').value;
    const amount = Number(document.getElementById('settle-amount').value);
    const fee = Number(document.getElementById('settle-fee').value) || 0;
    const startLimit = loan.startDate || loan.firstPaymentDate;
    if (!isValidISODate(date)) {
      this.showToast('Indica una fecha de liquidación válida.', 'error');
      return;
    }
    if (date < startLimit) {
      this.showToast('La liquidación no puede ser anterior al inicio del préstamo.', 'error');
      return;
    }
    if (!Number.isFinite(amount) || amount < 0 || !Number.isFinite(fee) || fee < 0) {
      this.showToast('Revisa los importes de la liquidación.', 'error');
      return;
    }
    let updated;
    try {
      updated = this.sanitizeLoanRecord({
        ...loan,
        settledOn: date,
        settlementAmount: amount,
        settlementFee: fee,
        registerSettlement: document.getElementById('settle-register').checked,
      });
    } catch (error) {
      this.showToast(`Revisa la liquidación: ${error.message}`, 'error');
      return;
    }
    const index = this.db.loans.findIndex((l) => l.id === loan.id);
    this.db.loans[index] = updated;
    this.loansVersion = (this.loansVersion || 0) + 1;
    this.closeModal();
    this.renderAll();
    this.showToast(
      date <= this.localDateInputValue()
        ? 'Préstamo liquidado. Ya no se registrarán más cuotas.'
        : 'Liquidación programada.',
      'success',
    );
    await this.saveData();
  }

  async reopenLoan(id) {
    const loan = (this.db.loans || []).find((l) => l.id === id);
    if (!loan || !loan.settledOn) return;
    const registered =
      loan.registerSettlement !== false ? (loan.settlementAmount || 0) + (loan.settlementFee || 0) : 0;
    const confirmed = confirm(
      `¿Reabrir el préstamo «${loan.name}»?\n\n` +
        `Se quitará la liquidación${registered > 0 ? ` (${this.formatCurrency(registered)} registrados como gasto)` : ''} ` +
        `y volverán a generarse las cuotas posteriores a ${formatDateDisplay(loan.settledOn)}.`,
    );
    if (!confirmed) return;
    this.db.loans = this.db.loans.map((l) =>
      l.id === id
        ? { ...l, settledOn: '', settlementAmount: 0, settlementFee: 0, registerSettlement: true }
        : l,
    );
    this.loansVersion = (this.loansVersion || 0) + 1;
    this.showToast('Préstamo reabierto.', 'info');
    this.renderAll();
    await this.saveData();
  }

  // ---------- Valoración de financiaciones ----------
  // Referencias orientativas de TAE media por tipo (España, 2026): consumo y tarjetas según el Banco de España,
  // préstamos personales según Asufin e hipotecas según el tipo medio publicado en el BOE. Son editables.
  getDefaultReferenceRates(...args) {
    return this.creditEngine.getDefaultReferenceRates(...args);
  }

  sanitizeReferenceRates(...args) {
    return this.creditEngine.sanitizeReferenceRates(...args);
  }

  getReferenceRates(...args) {
    return this.creditEngine.getReferenceRates(...args);
  }

  renderReferenceRatesEditor() {
    const refs = this.getReferenceRates();
    Object.entries(refs.rates).forEach(([type, value]) => {
      const input = document.getElementById(`ref-rate-${type}`);
      if (input) input.value = value;
    });
    const dateInput = document.getElementById('ref-updated');
    if (dateInput) dateInput.value = refs.updated;
    const note = document.getElementById('ref-stale-note');
    if (note) {
      const [uy, um] = refs.updated.split('-').map(Number);
      const now = new Date();
      const months = (now.getFullYear() - uy) * 12 + (now.getMonth() + 1 - um);
      note.textContent =
        months >= 6
          ? `Estas referencias tienen unos ${months} meses: conviene revisarlas antes de fiarte de la comparación.`
          : '';
    }
    this.updateValuationChecklistLabel();
  }

  // La primera casilla de "Antes de firmar" habla de la FEIN en hipotecas y de la INE en el resto.
  updateValuationChecklistLabel() {
    const ineLabel = document.getElementById('lv-chk-ine-label');
    const typeSelect = document.getElementById('lv-type');
    if (ineLabel && typeSelect) {
      ineLabel.textContent =
        typeSelect.value === 'mortgage'
          ? 'Me han entregado la FEIN con al menos 10 días de antelación.'
          : 'Me han entregado la información normalizada europea (INE).';
    }
  }

  async saveReferenceRates() {
    const defaults = this.getDefaultReferenceRates();
    const rates = {};
    for (const type of Object.keys(defaults.rates)) {
      const input = document.getElementById(`ref-rate-${type}`);
      const value = Number(input ? input.value : NaN);
      if (!input || input.value === '' || !Number.isFinite(value) || value < 0 || value > 100) {
        this.showToast('Revisa las referencias: cada TAE debe estar entre 0 y 100.', 'error');
        return;
      }
      rates[type] = Money.round(value);
    }
    const updated = document.getElementById('ref-updated').value;
    if (!isValidISODate(updated)) {
      this.showToast('Indica la fecha de los datos de referencia.', 'error');
      return;
    }
    this.db.settings = {
      ...(this.db.settings || { currency: '€' }),
      referenceRates: { updated, rates },
    };
    this.showToast('Referencias guardadas.', 'success');
    this.renderAll();
    await this.saveData();
  }

  async resetReferenceRates() {
    if (this.db.settings) delete this.db.settings.referenceRates;
    this.showToast('Referencias restablecidas a los valores iniciales.', 'info');
    this.renderAll();
    await this.saveData();
  }

  // TAE a partir de los flujos: se recibe el capital menos la comisión de apertura y se pagan las cuotas.

  computeAPR(...args) {
    return this.creditEngine.computeAPR(...args);
  }
  impliedPeriodicRate(...args) {
    return this.creditEngine.impliedPeriodicRate(...args);
  }
  annuityPayment(...args) {
    return this.creditEngine.annuityPayment(...args);
  }
  // Ingresos, gastos y deuda actuales: media de los últimos 3 meses cerrados con datos propios.
  getFinanceSnapshot(...args) {
    return this.forecastEngine.getFinanceSnapshot(...args);
  }
  // Capacidad de pago: cuotas sobre ingresos, margen mensual y colchón de ahorro.
  buildCapacityIndicators(...args) {
    return this.creditEngine.buildCapacityIndicators(...args);
  }

  // Valoración de una financiación (nueva o registrada). Devuelve puntuación, bloques e indicadores.
  // Es una guía orientativa con umbrales habituales, no asesoramiento financiero.
  evaluateFinancing(...args) {
    return this.creditEngine.evaluateFinancing(...args);
  }

  valuationChipClass(status) {
    return (
      {
        ok: 'bg-apple-green/20 text-apple-green',
        warn: 'bg-apple-orange/20 text-apple-orange',
        bad: 'bg-apple-red/20 text-apple-red',
        na: 'bg-white/10 text-gray-400',
      }[status] || 'bg-white/10 text-gray-400'
    );
  }

  valuationStatusLabel(status) {
    return (
      { ok: 'Correcto', warn: 'A revisar', bad: 'Preocupante', na: 'Sin datos' }[status] || 'Sin datos'
    );
  }

  // ---------- Panel de Análisis: préstamos vigentes ----------
  renderLoanAnalysisPanel() {
    const panel = document.getElementById('analysis-loans-panel');
    if (!panel) return;
    const todayISO = this.localDateInputValue();
    const active = (this.db.loans || [])
      .map((loan) => ({ loan, stats: this.getLoanStats(loan, todayISO) }))
      .filter((entry) => entry.stats.status === 'active' || entry.stats.status === 'upcoming');
    panel.classList.toggle('hidden', active.length === 0);
    if (!active.length) return;

    const fmt = (value) => this.formatCurrency(value);
    const snapshot = this.getFinanceSnapshot();
    const refs = this.getReferenceRates();
    const types = this.getLoanTypes();
    const chip = (status, text) =>
      `<span class="px-2 py-0.5 rounded text-[11px] font-medium whitespace-nowrap ${this.valuationChipClass(status)}">${escapeHTML(text)}</span>`;

    const capacity = this.buildCapacityIndicators({
      mode: 'registered',
      income: snapshot.income,
      debtAfter: snapshot.debtMonthly,
      expenseAfter: snapshot.expense,
      cashAfter: snapshot.balance,
      hasBalance: snapshot.hasData,
    });
    const ratioIndicator = capacity.find((indicator) => indicator.id === 'ratio');
    const summary = document.getElementById('analysis-loans-summary');
    if (summary) {
      summary.innerHTML = `
                        <div class="flex flex-wrap items-center justify-between gap-2">
                            <div><span class="text-gray-400">Carga total de deuda este mes:</span> <span class="text-white font-semibold">${fmt(snapshot.debtMonthly)}</span>${snapshot.income > 0 ? ` <span class="text-gray-400">· ${((snapshot.debtMonthly / snapshot.income) * 100).toFixed(0)}% de tus ingresos</span>` : ''}</div>
                            <div class="flex flex-wrap gap-1.5">${capacity.map((indicator) => chip(indicator.status, indicator.short)).join('')}</div>
                        </div>
                        ${ratioIndicator && ratioIndicator.status !== 'ok' && ratioIndicator.status !== 'na' ? `<div class="text-[11px] text-gray-400">${escapeHTML(ratioIndicator.message)}</div>` : ''}
                        ${(() => {
                          const proratedLoans = this.getLoanSeries(new Date()).filter(
                            (item) => item.periodMonths > 1,
                          );
                          const notice = this.prorationNoticeHtml({
                            mode: 'prorated',
                            type: 'expense',
                            monthly: Money.total(proratedLoans, (item) => item.monthlyAmount),
                            count: proratedLoans.length,
                          });
                          return notice ? `<div class="text-[11px] text-gray-400">${notice}</div>` : '';
                        })()}`;
    }

    const list = document.getElementById('analysis-loans-list');
    if (!list) return;
    list.innerHTML = '';
    active.forEach(({ loan, stats }) => {
      const evaluation = this.evaluateFinancing(
        {
          type: loan.type,
          capital: loan.principal,
          installments: loan.installments,
          installmentAmount: loan.installmentAmount,
          lastInstallmentAmount: loan.lastInstallmentAmount,
          extraPerInstallment: loan.extraPerInstallment,
          apr: loan.apr,
          openingFee: loan.openingFee,
          downPayment: loan.downPayment,
          frequency: loan.frequency,
          earlyFeePct: null,
          insuranceRequired: null,
          checklist: null,
        },
        {
          mode: 'registered',
          income: snapshot.income,
          debtAfter: snapshot.debtMonthly,
          expenseAfter: snapshot.expense,
          cashAfter: snapshot.balance,
          hasBalance: snapshot.hasData,
        },
        { skip: ['capacity', 'conditions'] },
      );
      const monthly = Money.monthly(loan.installmentAmount, loan.extraPerInstallment, loan.frequency);
      const aprText =
        evaluation.numbers.apr !== null
          ? `TAE ${evaluation.numbers.apr.toFixed(1)}%${evaluation.numbers.aprSource === 'computed' ? ' (calculada)' : ''} · media ${evaluation.numbers.refApr}%`
          : 'TAE sin datos';
      const shareText =
        snapshot.income > 0
          ? `Cuota ${fmt(monthly)} · ${((monthly / snapshot.income) * 100).toFixed(0)}% de tus ingresos`
          : `Cuota ${fmt(monthly)}`;
      const termText =
        stats.status === 'upcoming'
          ? `Empieza el ${formatDateDisplay(loan.firstPaymentDate)}`
          : `Quedan ${stats.remaining.length} ${stats.remaining.length === 1 ? 'cuota' : 'cuotas'} (hasta ${this.monthLabelLong(stats.lastDate.slice(0, 7))})`;
      const verdicts = { ok: 'Buenas condiciones', warn: 'Mejorables', bad: 'Poco favorables' };
      const chipHtml =
        evaluation.score === null
          ? chip('na', 'Sin datos')
          : chip(evaluation.status, `${evaluation.score} · ${verdicts[evaluation.status]}`);
      const reason =
        evaluation.score === null
          ? 'Añade el capital y la TAE del préstamo para poder valorarlo.'
          : evaluation.status !== 'ok' && evaluation.reasons.length
            ? evaluation.reasons[0].message
            : '';
      const row = document.createElement('div');
      row.className = 'py-3 flex flex-wrap items-start justify-between gap-3';
      row.innerHTML = `
                        <div class="min-w-0 space-y-0.5">
                            <div class="text-xs font-medium text-white truncate">${escapeHTML(loan.name)} <span class="text-gray-500 font-normal">· ${escapeHTML((types[loan.type] || types.other).label)}</span></div>
                            <div class="text-[11px] text-gray-400">${escapeHTML(aprText)} · ${escapeHTML(shareText)} · ${escapeHTML(termText)}</div>
                            ${reason ? `<div class="text-[11px] text-gray-500">${escapeHTML(reason)}</div>` : ''}
                        </div>
                        ${chipHtml}
                    `;
      list.appendChild(row);
    });
  }

  // ---------- Asistente: valorar una financiación y simular alternativas ----------
  runLoanValuation() {
    const read = (id) => document.getElementById(id);
    const number = (id) => {
      const raw = read(id).value;
      return raw === '' ? 0 : Number(raw);
    };
    const installments = Math.floor(number('lv-installments'));
    const capital = number('lv-capital');
    const resolved = this.resolveLoanAmounts(
      installments,
      number('lv-amount'),
      number('lv-total'),
      number('lv-last'),
    );
    if (!(capital > 0) || installments < 1 || installments > 600 || !(resolved.installmentAmount > 0)) {
      this.showToast(
        'Indica el importe a financiar, el número de cuotas y la cuota (o el total a devolver).',
        'error',
      );
      return;
    }
    const earlyRaw = read('lv-early').value;
    const input = {
      type: read('lv-type').value,
      capital,
      installments,
      installmentAmount: resolved.installmentAmount,
      lastInstallmentAmount: resolved.lastInstallmentAmount,
      extraPerInstallment: number('lv-extra'),
      apr: number('lv-apr'),
      tin: number('lv-tin'),
      openingFee: number('lv-fee'),
      downPayment: number('lv-down'),
      frequency: 1,
      earlyFeePct: earlyRaw === '' ? null : Number(earlyRaw),
      insuranceRequired: read('lv-insurance-required').checked ? true : null,
      checklist: {
        ine: read('lv-chk-ine').checked,
        withdraw: read('lv-chk-withdraw').checked,
        insuranceOptional: read('lv-chk-insopt').checked,
        authorized: read('lv-chk-auth').checked,
      },
    };
    const snapshot = this.getFinanceSnapshot();
    const evaluation = this.evaluateFinancing(input, this.buildNewLoanFinance(input, snapshot));
    this._lastValuation = { input, snapshot, evaluation, note: resolved.note };
    this.renderValuationResult();
  }

  buildNewLoanFinance(...args) {
    return this.creditEngine.buildNewLoanFinance(...args);
  }

  renderValuationResult() {
    const box = document.getElementById('lv-result');
    const last = this._lastValuation;
    if (!box || !last) return;
    const { input, snapshot, evaluation, note } = last;
    const fmt = (value) => this.formatCurrency(value);
    const chip = (status, text) =>
      `<span class="px-2 py-0.5 rounded text-[11px] font-medium whitespace-nowrap ${this.valuationChipClass(status)}">${escapeHTML(text)}</span>`;
    const tone = {
      ok: 'text-apple-green',
      warn: 'text-apple-orange',
      bad: 'text-apple-red',
      na: 'text-gray-400',
    }[evaluation.status];
    const verdicts = {
      ok: 'Buena opción',
      warn: 'Aceptable, con puntos a revisar',
      bad: 'Poco recomendable con estas condiciones',
    };
    const numbers = evaluation.numbers;
    const facts = [];
    if (numbers.apr !== null)
      facts.push(
        `TAE ${numbers.apr.toFixed(2)}%${numbers.aprSource === 'computed' ? ' (calculada)' : ''} · media ${numbers.refApr}%`,
      );
    facts.push(`Cuota ${fmt(numbers.monthly)} al mes`);
    if (numbers.interest !== null) facts.push(`Intereses ${fmt(numbers.interest)}`);
    facts.push(`Total a pagar con entrada y comisión ${fmt(numbers.totalPaid)}`);

    const blocksHtml = evaluation.blocks
      .map((block) => {
        const flagged = block.indicators.filter(
          (indicator) => indicator.status === 'bad' || indicator.status === 'warn',
        );
        const summary = flagged.length
          ? flagged[0].message
          : block.score === null
            ? 'Sin datos suficientes.'
            : 'Todo dentro de lo habitual.';
        return `<div class="p-3 rounded-xl bg-white/5 border border-white/10 space-y-1">
                        <div class="flex items-center justify-between gap-2"><span class="text-xs font-semibold text-white">${escapeHTML(block.name)}</span>${chip(block.status, this.valuationStatusLabel(block.status))}</div>
                        <div class="text-[11px] text-gray-400">${escapeHTML(summary)}</div>
                    </div>`;
      })
      .join('');
    const detailHtml = evaluation.blocks
      .map(
        (block) => `
                    <div class="space-y-1"><div class="text-[11px] uppercase tracking-wider text-gray-500">${escapeHTML(block.name)}</div>
                    ${block.indicators.map((indicator) => `<div class="flex items-start justify-between gap-2"><span class="text-gray-300"><span class="text-white">${escapeHTML(indicator.label)}:</span> ${escapeHTML(indicator.message)}</span>${chip(indicator.status, this.valuationStatusLabel(indicator.status))}</div>`).join('')}</div>`,
      )
      .join('');
    const conclusion = evaluation.reasons.length
      ? `Lo que más conviene revisar: ${evaluation.reasons.map((reason) => reason.message).join(' ')}`
      : 'No se detectan puntos débiles con los datos indicados.';

    box.innerHTML = `
                    <div class="p-4 rounded-2xl bg-white/5 border border-white/10 space-y-4">
                        <div class="flex flex-wrap items-center gap-4">
                            <div class="text-4xl font-bold ${tone}">${evaluation.score === null ? '—' : evaluation.score}<span class="text-base font-normal text-gray-400">/100</span></div>
                            <div class="min-w-0">
                                <div class="text-sm font-semibold text-white">${escapeHTML(verdicts[evaluation.status] || 'Sin datos suficientes')}</div>
                                <div class="text-[11px] text-gray-400">${facts.map(escapeHTML).join(' · ')}</div>
                            </div>
                        </div>
                        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">${blocksHtml}</div>
                        <p class="text-xs text-gray-300">${escapeHTML(conclusion)}</p>
                        ${note ? `<p class="text-[11px] text-apple-blue">${escapeHTML(note)}</p>` : ''}
                        <details class="text-xs"><summary class="cursor-pointer text-gray-400">Ver detalle de cada indicador</summary><div class="mt-2 space-y-3">${detailHtml}</div></details>
                        <p class="text-[11px] text-gray-500">Guía orientativa con umbrales habituales y referencias aproximadas. No es asesoramiento financiero: compara siempre varias ofertas y lee el contrato.</p>
                    </div>

                    <div class="p-4 rounded-2xl bg-white/5 border border-white/10 space-y-3 text-xs">
                        <h4 class="text-xs font-semibold text-white">Probar alternativas</h4>
                        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div><label class="block text-gray-400 mb-1" for="lv-sim-down">Entrada adicional (€)</label>
                                <input type="number" id="lv-sim-down" min="0" step="0.01" value="0" oninput="app.updateLoanSimulation()" class="w-full px-3 py-2 apple-input rounded-xl text-white font-mono"></div>
                            <div><label class="block text-gray-400 mb-1" for="lv-sim-n">Número de cuotas</label>
                                <input type="number" id="lv-sim-n" min="1" max="600" step="1" value="${input.installments}" oninput="app.updateLoanSimulation()" class="w-full px-3 py-2 apple-input rounded-xl text-white font-mono"></div>
                        </div>
                        <div class="flex flex-wrap gap-2">
                            <button type="button" onclick="app.applySimulationPreset('shorter')" class="px-3 py-1.5 rounded-lg bg-white/10 text-gray-300 hover:bg-white/15">12 cuotas menos</button>
                            <button type="button" onclick="app.applySimulationPreset('down')" class="px-3 py-1.5 rounded-lg bg-white/10 text-gray-300 hover:bg-white/15">+10% de entrada</button>
                            <button type="button" onclick="app.applySimulationPreset('reset')" class="px-3 py-1.5 rounded-lg bg-white/10 text-gray-300 hover:bg-white/15">Restablecer</button>
                        </div>
                        <div id="lv-sim-result"></div>
                    </div>
                `;
    this.updateLoanSimulation();
  }

  applySimulationPreset(kind) {
    const last = this._lastValuation;
    if (!last) return;
    const downInput = document.getElementById('lv-sim-down');
    const countInput = document.getElementById('lv-sim-n');
    if (kind === 'shorter') {
      countInput.value = String(Math.max(1, last.input.installments - 12));
      downInput.value = '0';
    } else if (kind === 'down') {
      downInput.value = String(Money.divide(Money.add(last.input.capital, last.input.downPayment), 10));
      countInput.value = String(last.input.installments);
    } else {
      downInput.value = '0';
      countInput.value = String(last.input.installments);
    }
    this.updateLoanSimulation();
  }

  // Simulador: mismo tipo de interés, otra entrada y/u otro plazo. La TAE se recalcula con las comisiones.
  updateLoanSimulation() {
    const box = document.getElementById('lv-sim-result');
    const last = this._lastValuation;
    if (!box || !last) return;
    const { input, snapshot } = last;
    const fmt = (value) => this.formatCurrency(value);
    const message = (text, tone = 'text-gray-400') => {
      box.innerHTML = `<div class="${tone}">${escapeHTML(text)}</div>`;
    };
    const extraDown = Math.max(0, Number(document.getElementById('lv-sim-down').value) || 0);
    const altCount = Math.floor(Number(document.getElementById('lv-sim-n').value) || 0);
    if (altCount < 1 || altCount > 600)
      return message('Indica un número de cuotas entre 1 y 600.', 'text-apple-orange');
    if (extraDown >= input.capital)
      return message(
        'La entrada adicional debe ser menor que el importe a financiar.',
        'text-apple-orange',
      );
    const rate =
      FinanceMath.rate(
        input.capital,
        Array.from({ length: input.installments }, (_, i) =>
          i === input.installments - 1 && input.lastInstallmentAmount > 0
            ? input.lastInstallmentAmount
            : input.installmentAmount,
        ),
      )?.toNumber() ?? null;
    if (rate === null)
      return message('Para simular necesito el importe a financiar, el número de cuotas y la cuota.');

    const scenario = (capital, count, down, payment, last = input.lastInstallmentAmount) => {
      const adjusted = {
        ...input,
        capital,
        installments: count,
        installmentAmount: payment,
        lastInstallmentAmount: last,
        apr: 0,
        downPayment: down,
      };
      const evaluation = this.evaluateFinancing(adjusted, this.buildNewLoanFinance(adjusted, snapshot));
      const ratio =
        snapshot.income > 0
          ? ((snapshot.debtMonthly + evaluation.numbers.monthly) / snapshot.income) * 100
          : null;
      return { evaluation, ratio, count, down };
    };
    const base = scenario(input.capital, input.installments, input.downPayment, input.installmentAmount);
    const altCapital = Money.add(input.capital, -extraDown);
    const q = FinanceMath.quote(cents(altCapital), rate, altCount);
    const altPayment = q.regular / 100;
    const alt = scenario(
      altCapital,
      q.count,
      Money.add(input.downPayment, extraDown),
      altPayment,
      q.last / 100,
    );
    const asCount = (value) => String(Math.round(value));
    const asPercent = (value) => `${value.toFixed(1)}%`;
    const asPoints = (value) => `${value.toFixed(1)} pp`;
    // [etiqueta, antes, después, formato, formato de la diferencia, ¿menos es mejor? (null = neutro)]
    const rows = [
      ['Cuota mensual', base.evaluation.numbers.monthly, alt.evaluation.numbers.monthly, fmt, fmt, true],
      [
        'Última cuota (sin extras)',
        input.lastInstallmentAmount || input.installmentAmount,
        q.last / 100,
        fmt,
        fmt,
        true,
      ],
      ['Número de cuotas', base.count, alt.count, asCount, asCount, null],
      [
        'Intereses totales',
        base.evaluation.numbers.interest,
        alt.evaluation.numbers.interest,
        fmt,
        fmt,
        true,
      ],
      [
        'Total pagado (con entrada y comisión)',
        base.evaluation.numbers.totalPaid,
        alt.evaluation.numbers.totalPaid,
        fmt,
        fmt,
        true,
      ],
      ['Cuotas sobre tus ingresos', base.ratio, alt.ratio, asPercent, asPoints, true],
      ['Puntuación', base.evaluation.score, alt.evaluation.score, asCount, asCount, false],
    ];
    const diffCell = (before, after, diffFormat, lowerIsBetter) => {
      if (before === null || after === null || lowerIsBetter === null)
        return '<span class="text-gray-500">—</span>';
      const diff = after - before;
      if (Math.abs(diff) < 0.005) return '<span class="text-gray-500">=</span>';
      const good = lowerIsBetter ? diff < 0 : diff > 0;
      return `<span class="${good ? 'text-apple-green' : 'text-apple-orange'}">${diff > 0 ? '+' : '−'}${escapeHTML(diffFormat(Math.abs(diff)))}</span>`;
    };
    box.innerHTML = `
                    <div class="overflow-x-auto"><table class="w-full text-left text-xs">
                        <thead class="text-gray-400 uppercase text-[10px]"><tr><th class="py-2 pr-3">&nbsp;</th><th class="py-2 px-3 text-right">Tu oferta</th><th class="py-2 px-3 text-right">Alternativa</th><th class="py-2 pl-3 text-right">Diferencia</th></tr></thead>
                        <tbody class="divide-y divide-white/5">${rows
                          .map(
                            ([label, before, after, format, diffFormat, lowerIsBetter]) => `
                            <tr><td class="py-2 pr-3 text-gray-300">${escapeHTML(label)}</td>
                            <td class="py-2 px-3 text-right font-mono text-white">${before === null ? '—' : escapeHTML(format(before))}</td>
                            <td class="py-2 px-3 text-right font-mono text-white">${after === null ? '—' : escapeHTML(format(after))}</td>
                            <td class="py-2 pl-3 text-right font-mono">${diffCell(before, after, diffFormat, lowerIsBetter)}</td></tr>`,
                          )
                          .join('')}
                        </tbody></table></div>
                    <p class="text-[11px] text-gray-500 mt-2">Se mantiene el mismo tipo de interés implícito de la oferta; la entrada adicional reduce el importe financiado. La TAE de ambas columnas se calcula con tus datos, así que la puntuación puede diferir de la anterior. Resultados orientativos.</p>`;
  }

  // Resumen en vivo del formulario: fechas, total de cuotas, intereses y avisos de coherencia.
  updateLoanFormSummary() {
    const box = document.getElementById('loan-summary');
    if (!box) return;
    const read = (id) => document.getElementById(id);
    const number = (id) => {
      const value = Number(read(id) ? read(id).value : 0);
      return Number.isFinite(value) ? value : 0;
    };
    const installments = Math.floor(number('loan-installments'));
    const first = read('loan-first').value;
    const resolved = this.resolveLoanAmounts(
      installments,
      number('loan-amount'),
      number('loan-total'),
      number('loan-last-amount'),
    );
    const lines = [];
    if (installments < 1 || !isValidISODate(first) || !(resolved.installmentAmount > 0)) {
      box.innerHTML =
        '<div class="text-gray-400">Rellena la fecha de la primera cuota, el número de cuotas y el importe de la cuota (o el total a devolver) para ver el resumen.</div>';
      return;
    }
    const draft = {
      firstPaymentDate: first,
      frequency: Number(read('loan-frequency').value) || 1,
      installments,
      installmentAmount: resolved.installmentAmount,
      lastInstallmentAmount: resolved.lastInstallmentAmount,
      extraPerInstallment: number('loan-extra'),
      cancelledOn: isValidISODate(read('loan-cancel').value) ? read('loan-cancel').value : '',
    };
    const schedule = this.getLoanSchedule(draft);
    if (!schedule.length) {
      box.innerHTML =
        '<div class="text-apple-orange">La fecha de cancelación es anterior a la primera cuota.</div>';
      return;
    }
    const total = Money.total(schedule, (item) => item.amount);
    const fee = number('loan-fee');
    const principal = number('loan-principal');
    lines.push(
      `<div><span class="text-gray-500">Calendario:</span> ${schedule.length} ${schedule.length === 1 ? 'cuota' : 'cuotas'}, de ${escapeHTML(formatDateDisplay(schedule[0].date))} a ${escapeHTML(formatDateDisplay(schedule[schedule.length - 1].date))}</div>`,
    );
    lines.push(
      `<div><span class="text-gray-500">Total en cuotas:</span> <span class="text-white font-medium">${this.formatCurrency(total)}</span>${fee > 0 ? ` + ${this.formatCurrency(fee)} de comisión de apertura` : ''}</div>`,
    );
    const down = number('loan-down');
    if (down > 0) {
      lines.push(
        `<div><span class="text-gray-500">Coste total con entrada:</span> <span class="text-white font-medium">${this.formatCurrency(down + total + fee)}</span> (entrada ${this.formatCurrency(down)} + cuotas${fee > 0 ? ' + comisión' : ''})</div>`,
      );
    }
    if (principal > 0) {
      const interest = Math.max(
        0,
        Money.add(total, -number('loan-extra') * schedule.length, -principal),
      );
      lines.push(
        `<div><span class="text-gray-500">Intereses estimados:</span> <span class="text-white font-medium">${this.formatCurrency(interest)}</span></div>`,
      );
    }
    if (resolved.note) lines.push(`<div class="text-apple-blue">${escapeHTML(resolved.note)}</div>`);
    const declaredTotal = number('loan-total');
    if (
      declaredTotal > 0 &&
      Math.abs(declaredTotal - (total - number('loan-extra') * schedule.length)) > 0.01
    ) {
      lines.push(
        `<div class="text-apple-orange">Las cuotas suman ${this.formatCurrency(total - number('loan-extra') * schedule.length)} y el total indicado es ${this.formatCurrency(declaredTotal)}. Revisa la cuota o el número de cuotas.</div>`,
      );
    }
    box.innerHTML = lines.join('');
  }

  async saveLoan(e, existingId) {
    e.preventDefault();
    const read = (id) => document.getElementById(id);
    const number = (id) => {
      const raw = read(id).value;
      return raw === '' ? 0 : Number(raw);
    };
    const installments = Math.floor(number('loan-installments'));
    const resolved = this.resolveLoanAmounts(
      installments,
      number('loan-amount'),
      number('loan-total'),
      number('loan-last-amount'),
    );
    const categoryChoice = read('loan-category').value;
    const previous = existingId ? (this.db.loans || []).find((l) => l.id === existingId) : null;
    let loan;
    try {
      loan = this.sanitizeLoanRecord({
        id: existingId || `loan_${crypto.randomUUID()}`,
        name: read('loan-name').value,
        lender: read('loan-lender').value,
        type: read('loan-type').value,
        category: categoryChoice,
        startDate: read('loan-start').value,
        firstPaymentDate: read('loan-first').value,
        frequency: Number(read('loan-frequency').value),
        installments,
        installmentAmount: resolved.installmentAmount,
        lastInstallmentAmount: resolved.lastInstallmentAmount,
        extraPerInstallment: number('loan-extra'),
        principal: number('loan-principal'),
        totalAmount: number('loan-total'),
        interestRate: number('loan-rate'),
        apr: number('loan-apr'),
        openingFee: number('loan-fee'),
        downPayment: number('loan-down'),
        downPaymentDate: read('loan-down-date').value,
        registerDownPayment: read('loan-register-down').checked,
        settledOn: previous ? previous.settledOn : '',
        settlementAmount: previous ? previous.settlementAmount : 0,
        settlementFee: previous ? previous.settlementFee : 0,
        registerSettlement: previous ? previous.registerSettlement : true,
        fromMonth:
          this.db.loans.find((l) => l.id === existingId)?.fromMonth ||
          this.localDateInputValue().slice(0, 7),
        includePast: read('loan-include-past').checked,
        cancelledOn: read('loan-cancel').value,
        notes: read('loan-notes').value,
      });
    } catch (error) {
      this.showToast(`Revisa el préstamo: ${error.message}`, 'error');
      return;
    }
    if (loan.startDate && loan.startDate > loan.firstPaymentDate) {
      this.showToast('La fecha de inicio no puede ser posterior a la primera cuota.', 'error');
      return;
    }
    if (loan.downPaymentDate && loan.downPaymentDate > loan.firstPaymentDate) {
      this.showToast('La fecha de la entrada no puede ser posterior a la primera cuota.', 'error');
      return;
    }
    if (loan.cancelledOn && loan.cancelledOn < loan.firstPaymentDate) {
      this.showToast('La cancelación anticipada no puede ser anterior a la primera cuota.', 'error');
      return;
    }
    if (categoryChoice === '__new_loans') {
      const existingCategory = this.db.categories.find(
        (c) => c.name.toLocaleLowerCase('es-ES') === 'préstamos y financiación',
      );
      if (existingCategory) loan.category = existingCategory.id;
      else {
        loan.category = `cat_${crypto.randomUUID()}`;
        this.db.categories.push({
          id: loan.category,
          name: 'Préstamos y Financiación',
          type: 'expense',
          icon: '🏦',
          color: '#64D2FF',
          budget: 0,
          group: 'needs',
        });
      }
    } else if (!this.db.categories.some((c) => c.id === categoryChoice && c.type === 'expense')) {
      this.showToast('Selecciona una categoría de gasto válida.', 'error');
      return;
    }
    if (!Array.isArray(this.db.loans)) this.db.loans = [];
    const index = this.db.loans.findIndex((l) => l.id === loan.id);
    if (index >= 0) this.db.loans[index] = loan;
    else this.db.loans.push(loan);
    this.loansVersion = (this.loansVersion || 0) + 1;

    this.closeModal();
    this.renderAll();
    this.showToast(
      resolved.note ||
        (existingId
          ? 'Préstamo actualizado.'
          : 'Préstamo añadido. Sus cuotas ya figuran como gasto en cada mes.'),
      'success',
    );
    await this.saveData();
  }

  async deleteLoan(id) {
    const loan = (this.db.loans || []).find((l) => l.id === id);
    if (!loan) return;
    const stats = this.getLoanStats(loan);
    const confirmed = confirm(
      `¿Quieres eliminar el préstamo «${loan.name}»?\n\n` +
        `Se quitarán sus ${stats.schedule.length} cuotas (${stats.paid.length} ya pagadas) de los meses correspondientes, ` +
        `por lo que cambiarán los totales, tendencias y análisis.\n\nPuedes recuperarla en Copias y papelera.`,
    );
    if (!confirmed) return;
    this.db.loans = this.db.loans.filter((l) => l.id !== id);
    if (this.expandedLoans) this.expandedLoans.delete(id);
    this.loansVersion = (this.loansVersion || 0) + 1;
    this.showToast('Préstamo eliminado.', 'info');
    this.renderAll();
    await this.saveData();
  }

  renderCategoryExpensesTab() {
    const tbody = document.getElementById('categories-monthly-summary-tbody');
    const tfoot = document.getElementById('ce-tfoot');
    const empty = document.getElementById('categories-monthly-summary-empty');
    if (!tbody || !tfoot || !empty) return;
    if (!this.expandedCategoryExpenses) this.expandedCategoryExpenses = new Set();
    this.renderCategoryTrend();

    const fmt = (value) => this.formatCurrency(value);
    const sumOf = (list) => Money.total(list, (tx) => Number(tx.amount) || 0);
    const setText = (id, text) => {
      const el = document.getElementById(id);
      if (el) el.textContent = text;
    };
    const setTone = (id, tone) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.classList.remove('text-white', 'text-gray-400', 'text-apple-green', 'text-apple-red');
      el.classList.add(tone);
    };

    const [year, month] = this.selectedMonth.split('-').map(Number);
    const previousKey = this.monthKeyFromDate(new Date(year, month - 2, 1));
    const previousLabel = this.monthLabelLong(previousKey);
    const currentTxs = this.getTransactionsForMonth(this.selectedMonth).filter(
      (tx) => tx.type === 'expense',
    );
    const previousTxs = this.getTransactionsForMonth(previousKey).filter((tx) => tx.type === 'expense');
    const totalSpent = sumOf(currentTxs);
    const totalPrevious = sumOf(previousTxs);

    // Una fila por categoría de gasto (más una fila "Sin categoría" si hay gastos huérfanos).
    const expenseCategories = this.db.categories.filter((c) => c.type === 'expense');
    const knownIds = new Set(expenseCategories.map((c) => c.id));
    const rows = expenseCategories.map((category) => {
      const txs = currentTxs.filter((tx) => tx.category === category.id);
      return {
        id: category.id,
        name: category.name,
        icon: category.icon || '🏷️',
        color: category.color || '#0A84FF',
        txs,
        spent: sumOf(txs),
        previousSpent: sumOf(previousTxs.filter((tx) => tx.category === category.id)),
        budget: Number(category.budget) || 0,
      };
    });
    const orphanTxs = currentTxs.filter((tx) => !knownIds.has(tx.category));
    const orphanPrevious = previousTxs.filter((tx) => !knownIds.has(tx.category));
    if (orphanTxs.length || orphanPrevious.length) {
      rows.push({
        id: '__uncategorized',
        name: 'Sin categoría',
        icon: '🏷️',
        color: '#8E8E93',
        txs: orphanTxs,
        spent: sumOf(orphanTxs),
        previousSpent: sumOf(orphanPrevious),
        budget: 0,
      });
    }
    rows.sort(
      (a, b) => b.spent - a.spent || a.name.localeCompare(b.name, 'es', { sensitivity: 'base' }),
    );
    // La tabla solo muestra las categorías con gasto este mes o el mes anterior. El resumen de arriba las sigue
    // contando todas ("X de N") y el selector de la evolución mantiene todas disponibles.
    const visibleRows = rows.filter((row) => row.spent > 0 || row.previousSpent > 0);
    this.categoryExpenseRows = visibleRows;

    // Comparativa con flecha y texto (no depende solo del color).
    const compare = (spent, previous) => {
      if (spent === 0 && previous === 0) return { text: '—', tone: 'text-gray-500' };
      if (previous === 0) return { text: `↑ Nuevo gasto (+${fmt(spent)})`, tone: 'text-apple-red' };
      const diff = spent - previous;
      if (diff === 0) return { text: '= Sin cambios', tone: 'text-gray-400' };
      const pct = (diff / previous) * 100;
      return {
        text: `${diff > 0 ? '↑ +' : '↓ −'}${fmt(Math.abs(diff))} (${pct > 0 ? '+' : ''}${pct.toFixed(1)}%)`,
        tone: diff > 0 ? 'text-apple-red' : 'text-apple-green',
      };
    };
    // Mismo semáforo que las tarjetas de Categorías: 80% y 100%.
    const budgetState = (spent, budget) => {
      const pct = (spent / budget) * 100;
      if (pct > 100) return { label: 'Excedido', tone: 'bg-apple-red/20 text-apple-red', pct };
      if (pct >= 80)
        return { label: 'Cerca del límite', tone: 'bg-apple-orange/20 text-apple-orange', pct };
      return { label: 'En rango', tone: 'bg-apple-green/20 text-apple-green', pct };
    };

    // ----- Resumen superior -----
    const totalCompare = totalPrevious > 0 ? this.percentChange(totalSpent, totalPrevious) : null;
    setText('ce-total-amount', totalSpent > 0 ? fmt(totalSpent) : '—');
    if (totalSpent === 0 && totalPrevious === 0) {
      setText('ce-total-note', 'Sin gastos en este mes ni en el anterior.');
      setTone('ce-total-note', 'text-gray-400');
    } else if (totalCompare === null) {
      setText('ce-total-note', `Sin gastos en ${previousLabel} para comparar.`);
      setTone('ce-total-note', 'text-gray-400');
    } else {
      const arrow = totalSpent > totalPrevious ? '↑' : totalSpent < totalPrevious ? '↓' : '=';
      setText(
        'ce-total-note',
        `${arrow} ${totalCompare >= 0 ? '+' : ''}${totalCompare.toFixed(1)}% frente a ${previousLabel}`,
      );
      setTone(
        'ce-total-note',
        totalSpent > totalPrevious
          ? 'text-apple-red'
          : totalSpent < totalPrevious
            ? 'text-apple-green'
            : 'text-gray-400',
      );
    }
    const withSpend = rows.filter((row) => row.spent > 0);
    const top = withSpend[0];
    setText('ce-top-name', top ? `${top.icon} ${top.name}` : '—');
    setText(
      'ce-top-note',
      top
        ? `${((top.spent / totalSpent) * 100).toFixed(1)}% del gasto del mes (${fmt(top.spent)})`
        : 'Sin gastos en el mes seleccionado.',
    );
    setText('ce-count', rows.length ? `${withSpend.length} de ${rows.length}` : '—');
    setText('ce-count-note', 'categorías de gasto con movimientos este mes.');

    // ----- Lo que más subió / bajó -----
    const highlights = document.getElementById('ce-highlights');
    if (highlights) {
      const describe = (list, sign, tone) =>
        list
          .map(
            (row) =>
              `${escapeHTML(row.icon)} ${escapeHTML(row.name)} (<span class="${tone}">${sign}${fmt(Math.abs(row.spent - row.previousSpent))}</span>)`,
          )
          .join(', ');
      if (totalSpent === 0 && totalPrevious === 0) {
        highlights.textContent = 'Sin gastos registrados en este mes ni en el anterior.';
      } else if (totalPrevious === 0) {
        highlights.textContent = `Sin gastos en ${previousLabel} para comparar.`;
      } else {
        const ups = rows
          .filter((row) => row.spent > row.previousSpent)
          .sort((a, b) => b.spent - b.previousSpent - (a.spent - a.previousSpent))
          .slice(0, 3);
        const downs = rows
          .filter((row) => row.spent < row.previousSpent)
          .sort((a, b) => a.spent - a.previousSpent - (b.spent - b.previousSpent))
          .slice(0, 3);
        const parts = [];
        if (ups.length)
          parts.push(
            `<span class="font-semibold text-white"><span class="text-apple-red" aria-hidden="true">↑</span> Lo que más subió:</span> ${describe(ups, '+', 'text-apple-red')}`,
          );
        if (downs.length)
          parts.push(
            `<span class="font-semibold text-white"><span class="text-apple-green" aria-hidden="true">↓</span> Lo que más bajó:</span> ${describe(downs, '−', 'text-apple-green')}`,
          );
        highlights.innerHTML = parts.length
          ? parts.join('<span class="mx-2 text-gray-600" aria-hidden="true">·</span>')
          : `Sin variaciones por categoría frente a ${escapeHTML(previousLabel)}.`;
      }
    }

    // ----- Tabla -----
    tbody.innerHTML = '';
    tfoot.innerHTML = '';
    const hiddenCount = rows.length - visibleRows.length;
    const hiddenNote = document.getElementById('ce-hidden-note');
    if (hiddenNote) {
      hiddenNote.textContent =
        hiddenCount > 0
          ? `No se ${hiddenCount === 1 ? 'muestra 1 categoría' : `muestran ${hiddenCount} categorías`} sin gasto en ${this.monthLabelLong(this.selectedMonth)} ni en ${previousLabel}.`
          : '';
      hiddenNote.classList.toggle('hidden', hiddenCount === 0);
    }
    empty.classList.toggle('hidden', visibleRows.length > 0);
    empty.textContent =
      rows.length === 0
        ? 'No hay categorías de gasto para mostrar.'
        : `Ninguna categoría tiene gasto en ${this.monthLabelLong(this.selectedMonth)} ni en ${previousLabel}.`;
    if (visibleRows.length === 0) return;

    visibleRows.forEach((row, index) => {
      const share = totalSpent > 0 ? (row.spent / totalSpent) * 100 : 0;
      const comparison = compare(row.spent, row.previousSpent);
      const expanded = row.spent > 0 && this.expandedCategoryExpenses.has(row.id);
      const label = `<span class="text-base leading-none" aria-hidden="true">${escapeHTML(row.icon)}</span><span class="font-medium">${escapeHTML(row.name)}</span>`;
      const nameCell =
        row.spent > 0
          ? `<button type="button" data-ce-toggle="${index}" onclick="app.toggleCategoryExpenseDetail(${index})" aria-expanded="${expanded}" ${expanded ? `aria-controls="cat-exp-detail-${index}"` : ''}
                               aria-label="${escapeHTML(row.name)}: ${expanded ? 'ocultar' : 'ver'} movimientos"
                               class="flex items-center gap-2.5 w-full text-left rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-apple-blue">
                               <i class="fa-solid ${expanded ? 'fa-chevron-down' : 'fa-chevron-right'} text-[9px] text-gray-400 w-3 text-center" aria-hidden="true"></i>${label}
                           </button>`
          : `<div class="flex items-center gap-2.5"><span class="w-3" aria-hidden="true"></span>${label}</div>`;
      let budgetCell = '<span class="text-gray-500">—</span>';
      let stateCell = '<span class="text-gray-500">—</span>';
      if (row.budget > 0) {
        const state = budgetState(row.spent, row.budget);
        budgetCell = `<div class="flex items-center justify-end gap-2 whitespace-nowrap">
                            <span class="font-mono text-gray-300">${fmt(row.budget)}</span>
                            
                        </div>`;
        stateCell = `<div class="flex items-center justify-end gap-2 whitespace-nowrap">
                            <span class="inline-block px-2 py-0.5 rounded text-[10px] font-semibold ${state.tone}">${state.pct.toFixed(0)}% · ${state.label}</span>
                        </div>`;
      }
      const tr = document.createElement('tr');
      tr.className = 'hover:bg-white/5 transition align-top';
      tr.innerHTML = `
                        <td class="p-3">${nameCell}</td>
                        <td class="p-3 text-right font-mono text-apple-red whitespace-nowrap">${fmt(row.spent)}</td>
                        <td class="p-3 text-right">
                            <div class="flex items-center justify-end gap-2">
                                <div class="hidden sm:block w-20 h-1.5 rounded-full bg-white/10 overflow-hidden" aria-hidden="true">
                                    <div class="h-full rounded-full" style="width: ${Math.min(100, share).toFixed(1)}%; background: ${escapeHTML(row.color)}"></div>
                                </div>
                                <span class="font-mono text-gray-300 whitespace-nowrap">${share.toFixed(1)}%</span>
                            </div>
                        </td>
                        <td class="p-3 text-right">${budgetCell}</td>
                        <td class="p-3 text-right">${stateCell}</td>
                        <td class="p-3 text-right font-mono whitespace-nowrap ${comparison.tone}">${comparison.text}</td>
                    `;
      tbody.appendChild(tr);

      if (expanded) {
        const recurrenceLabels = { monthly: 'Mensual', annual: 'Anual' };
        const sorted = [...row.txs].sort(this.getNewestFirstComparator());
        const shown = sorted.slice(0, 10);
        const items = shown
          .map(
            (tx) => `
                            <li class="flex items-center justify-between gap-3">
                                <span class="min-w-0 truncate text-gray-300"><span class="text-gray-500 mr-2">${escapeHTML(formatDateDisplay(tx.date))}</span>${escapeHTML(tx.concept)}${tx.loanId || recurrenceLabels[tx.recurrence] ? `<span class="ml-2 px-1.5 py-0.5 rounded bg-white/10 text-gray-400 text-[10px]">${tx.loanId ? 'Préstamo' : recurrenceLabels[tx.recurrence]}</span>` : ''}</span>
                                <span class="font-mono text-apple-red whitespace-nowrap">${fmt(tx.amount)}</span>
                            </li>`,
          )
          .join('');
        const more =
          sorted.length > shown.length
            ? `<p class="text-[11px] text-gray-500">y ${sorted.length - shown.length} movimientos más</p>`
            : '';
        const link =
          row.id !== '__uncategorized'
            ? `<button type="button" onclick="app.viewCategoryTransactions(${index})" class="text-xs text-apple-blue hover:underline">Ver en Transacciones →</button>`
            : '';
        const detail = document.createElement('tr');
        detail.innerHTML = `
                            <td colspan="2" class="p-3">
                                <div id="cat-exp-detail-${index}" class="px-4 py-3 bg-white/5 rounded-lg space-y-2 min-w-0" role="region" aria-label="Movimientos de ${escapeHTML(row.name)}">
                                    <ul class="space-y-1.5 text-xs">${items}</ul>
                                    ${more}
                                    ${link}
                                </div>
                            </td>
                            <td class="p-3"></td>
                            <td class="p-3"></td>
                            <td class="p-3"></td>
                            <td class="p-3"></td>`;
        tbody.appendChild(detail);
      }
    });

    // No se muestra una fila de total: los indicadores superiores ya resumen el gasto mensual.
  }

  // ---------- Evolución del gasto de una categoría ----------
  setCategoryTrendCategory(id) {
    this.categoryTrendId = id;
    this.renderCategoryTrend();
  }

  setCategoryTrendRange(range) {
    this.categoryTrendRange = range;
    this.renderCategoryTrend();
  }

  // Barras verticales con el gasto mensual de una categoría y una línea con su media mensual.
  // El periodo (3, 6 o 12 meses) termina en el mes seleccionado. La media se calcula desde el primer
  // mes con gasto en la categoría y no cuenta el mes en curso, que está incompleto.
  renderCategoryTrend() {
    const select = document.getElementById('cat-trend-select');
    const canvas = document.getElementById('chart-category-trend');
    const empty = document.getElementById('cat-trend-empty');
    const note = document.getElementById('cat-trend-note');
    const wrap = document.getElementById('cat-trend-chart-wrap');
    if (!select || !canvas || !empty || !note || !wrap) return;
    if (!this.charts) this.charts = {};

    const fmt = (value) => this.formatCurrency(value);
    const rangeSetting = [3, 6, 12].includes(this.categoryTrendRange) ? this.categoryTrendRange : 12;
    document.querySelectorAll('#cat-trend-range-group button').forEach((button) => {
      const active = Number(button.dataset.range) === rangeSetting;
      button.setAttribute('aria-pressed', String(active));
      button.classList.toggle('bg-apple-blue', active);
      button.classList.toggle('text-white', active);
      button.classList.toggle('text-gray-400', !active);
    });
    const showEmpty = (message) => {
      if (this.charts.categoryTrend) {
        this.charts.categoryTrend.destroy();
        delete this.charts.categoryTrend;
      }
      this._categoryTrendSignature = null;
      wrap.classList.add('hidden');
      empty.classList.remove('hidden');
      empty.textContent = message;
      canvas.setAttribute('aria-label', message);
    };

    // Categorías de gasto (y "Sin categoría" si hay gastos huérfanos).
    const expenseCategories = this.db.categories
      .filter((c) => c.type === 'expense')
      .sort((a, b) => a.name.localeCompare(b.name, 'es', { sensitivity: 'base' }));
    const knownIds = new Set(expenseCategories.map((c) => c.id));
    const allExpenses = this.getBalanceTransactions().filter((tx) => tx.type === 'expense');
    const options = expenseCategories.map((c) => ({
      id: c.id,
      label: `${c.icon || '🏷️'} ${c.name}`,
      name: c.name,
      color: c.color || '#0A84FF',
    }));
    if (allExpenses.some((tx) => !knownIds.has(tx.category)))
      options.push({
        id: '__uncategorized',
        label: '🏷️ Sin categoría',
        name: 'Sin categoría',
        color: '#8E8E93',
      });
    if (!options.length) {
      select.innerHTML = '';
      note.textContent = 'No hay categorías de gasto.';
      return showEmpty('No hay categorías de gasto para mostrar.');
    }
    const belongs = (tx, id) =>
      id === '__uncategorized' ? !knownIds.has(tx.category) : tx.category === id;

    // Categoría elegida; por defecto, la que más gasta en el mes seleccionado.
    let selectedId = this.categoryTrendId;
    if (!options.some((option) => option.id === selectedId)) {
      const monthExpenses = this.getTransactionsForMonth(this.selectedMonth).filter(
        (tx) => tx.type === 'expense',
      );
      let best = options[0];
      let bestTotal = 0;
      options.forEach((option) => {
        const total = Money.total(
          monthExpenses.filter((tx) => belongs(tx, option.id)),
          (tx) => Number(tx.amount) || 0,
        );
        if (total > bestTotal) {
          best = option;
          bestTotal = total;
        }
      });
      selectedId = best.id;
      this.categoryTrendId = selectedId;
    }
    const selected = options.find((option) => option.id === selectedId);
    select.innerHTML = options
      .map((option) => `<option value="${escapeHTML(option.id)}">${escapeHTML(option.label)}</option>`)
      .join('');
    select.value = selectedId;

    // Meses del periodo (3, 6 o 12): terminan en el mes seleccionado.
    const [endYear, endMonth] = this.selectedMonth.split('-').map(Number);
    const endIndex = endYear * 12 + (endMonth - 1);
    const keyOfIndex = (index) =>
      `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`;
    const startIndex = endIndex - rangeSetting + 1;

    const monthNames = [
      'Ene',
      'Feb',
      'Mar',
      'Abr',
      'May',
      'Jun',
      'Jul',
      'Ago',
      'Sep',
      'Oct',
      'Nov',
      'Dic',
    ];
    const keys = [];
    const labels = [];
    const values = [];
    for (let index = startIndex; index <= endIndex; index++) {
      const key = keyOfIndex(index);
      keys.push(key);
      labels.push(`${monthNames[index % 12]} ${String(Math.floor(index / 12)).slice(-2)}`);
      values.push(
        Money.total(
          this.getTransactionsForMonth(key).filter(
            (tx) => tx.type === 'expense' && belongs(tx, selectedId),
          ),
          (tx) => Number(tx.amount) || 0,
        ),
      );
    }
    const firstSpend = values.findIndex((value) => value > 0);
    if (firstSpend === -1) {
      note.textContent = `${selected.name}: sin gasto en el periodo seleccionado.`;
      return showEmpty('Esta categoría no tiene gasto en el periodo seleccionado.');
    }

    // Media mensual desde el primer mes con gasto, sin el mes en curso (incompleto).
    const currentKey = this.monthKeyFromDate(new Date());
    const averageValues = values.slice(firstSpend);
    const averageKeys = keys.slice(firstSpend);
    let excludedCurrent = false;
    if (averageKeys.length > 1 && averageKeys[averageKeys.length - 1] === currentKey) {
      averageValues.pop();
      excludedCurrent = true;
    }
    const average = Money.divide(
      Money.total(averageValues, (v) => v),
      averageValues.length,
    );
    const maxValue = Math.max(...values);
    const maxLabel = labels[values.indexOf(maxValue)];
    const total = Money.total(values, (v) => v);
    const summary = `${selected.name}: media de ${fmt(average)} al mes en ${averageValues.length} ${averageValues.length === 1 ? 'mes' : 'meses'}${excludedCurrent ? ' (sin contar el mes en curso, que está incompleto)' : ''}. Máximo ${fmt(maxValue)} en ${maxLabel}. Total del periodo ${fmt(total)}.`;
    note.textContent = summary;
    canvas.setAttribute('aria-label', summary);
    wrap.classList.remove('hidden');
    empty.classList.add('hidden');

    const chartTheme = this.getChartTheme();
    const signature = JSON.stringify([
      selectedId,
      labels,
      values,
      average,
      excludedCurrent,
      chartTheme.isDark,
    ]);
    if (this.charts.categoryTrend && this._categoryTrendSignature === signature) return;
    this._categoryTrendSignature = signature;

    const toRgba = (hex, alpha) => {
      const match = /^#?([0-9a-f]{6})$/i.exec(String(hex || ''));
      if (!match) return `rgba(10, 132, 255, ${alpha})`;
      const value = parseInt(match[1], 16);
      return `rgba(${(value >> 16) & 255}, ${(value >> 8) & 255}, ${value & 255}, ${alpha})`;
    };
    const isCurrent = (index) => keys[index] === currentKey;
    const showLabels = values.length <= 12;
    const valueLabels = {
      id: 'categoryTrendValueLabels',
      afterDatasetsDraw: (chart) => {
        if (!showLabels) return;
        const { ctx } = chart;
        ctx.save();
        ctx.font =
          '600 10px -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif';
        ctx.fillStyle = this.getChartTheme().text;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        chart.getDatasetMeta(0).data.forEach((bar, index) => {
          const value = Number(chart.data.datasets[0].data[index]);
          if (value > 0) ctx.fillText(fmt(value), bar.x, bar.y - 4);
        });
        ctx.restore();
      },
    };

    if (this.charts.categoryTrend) {
      this.charts.categoryTrend.destroy();
      delete this.charts.categoryTrend;
    }
    this.charts.categoryTrend = new Chart(canvas.getContext('2d'), {
      type: 'bar',
      plugins: [valueLabels],
      data: {
        labels,
        datasets: [
          {
            type: 'bar',
            label: 'Gasto del mes',
            data: values,
            order: 2,
            borderRadius: 6,
            maxBarThickness: 48,
            backgroundColor: values.map((_, index) =>
              toRgba(selected.color, isCurrent(index) ? 0.35 : 0.8),
            ),
            borderColor: values.map((_, index) =>
              isCurrent(index) ? toRgba(selected.color, 0.9) : 'transparent',
            ),
            borderWidth: values.map((_, index) => (isCurrent(index) ? 1.5 : 0)),
          },
          {
            type: 'line',
            label: `Media: ${fmt(average)}`,
            data: values.map(() => average),
            order: 1,
            borderColor: '#FF9F0A',
            backgroundColor: '#FF9F0A',
            borderWidth: 2,
            borderDash: [6, 6],
            pointRadius: 0,
            pointHoverRadius: 0,
            fill: false,
            tension: 0,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        layout: { padding: { top: showLabels ? 18 : 4 } },
        plugins: {
          legend: {
            labels: {
              color: chartTheme.muted,
              font: { size: 11 },
              usePointStyle: true,
              pointStyle: 'circle',
            },
          },
          tooltip: {
            callbacks: {
              label: (context) =>
                context.dataset.type === 'line'
                  ? context.dataset.label
                  : `${context.dataset.label}: ${fmt(context.parsed.y)}${isCurrent(context.dataIndex) ? ' (mes en curso, incompleto)' : ''}`,
            },
          },
        },
        scales: {
          x: {
            grid: { display: false },
            ticks: { color: chartTheme.muted, font: { size: 10 }, maxRotation: 0, autoSkip: true },
          },
          y: {
            beginAtZero: true,
            grid: { color: chartTheme.grid },
            ticks: { color: chartTheme.muted, font: { size: 10 }, callback: (value) => fmt(value) },
          },
        },
      },
    });
  }

  toggleCategoryExpenseDetail(index) {
    const row = (this.categoryExpenseRows || [])[index];
    if (!row) return;
    if (!this.expandedCategoryExpenses) this.expandedCategoryExpenses = new Set();
    if (this.expandedCategoryExpenses.has(row.id)) this.expandedCategoryExpenses.delete(row.id);
    else this.expandedCategoryExpenses.add(row.id);
    this.renderCategoryExpensesTab();
    const button = document.querySelector(`[data-ce-toggle="${index}"]`);
    if (button) button.focus();
  }

  // Abre Transacciones filtrada por el mes seleccionado, solo gastos y la categoría elegida.
  viewCategoryTransactions(index) {
    const row = (this.categoryExpenseRows || [])[index];
    if (!row || row.id === '__uncategorized') return;
    if ($('tx-by-account')) $('tx-by-account').value = '';
    this.switchTab('transactions');
    const search = document.getElementById('tx-search-input');
    const period = document.getElementById('tx-filter-period');
    const type = document.getElementById('tx-filter-type');
    const category = document.getElementById('tx-filter-category');
    if (search) search.value = '';
    if (type) type.value = 'expense';
    if (category) category.value = row.id;
    if (period) {
      const target = `month:${this.selectedMonth}`;
      period.value = [...period.options].some((option) => option.value === target) ? target : 'all';
    }
    this.renderTransactionsTable();
  }

  openCategoryModal(editingCat = null) {
    const container = document.getElementById('modal-container');
    container.classList.remove('hidden');

    const isEdit = !!editingCat;

    container.innerHTML = `
                    <div class="glass-panel max-w-sm w-full rounded-3xl p-6 shadow-2xl border border-white/10 space-y-4">
                        <div class="flex items-center justify-between border-b border-white/10 pb-3">
                            <h3 class="text-sm font-bold text-white">${isEdit ? 'Editar Categoría' : 'Nueva Categoría'}</h3>
                            <button onclick="app.closeModal()" class="text-gray-400 hover:text-white"><i class="fa-solid fa-xmark"></i></button>
                        </div>

                        <form id="cat-form" onsubmit="app.saveCategory(event, '${isEdit ? editingCat.id : ''}')" class="space-y-3 text-xs">
                            <div>
                                <label class="block text-gray-400 mb-1">Nombre</label>
                                <input type="text" id="cat-name" required placeholder="Ej: Transporte, Salud..."
                                    value="${escapeHTML(isEdit ? editingCat.name : '')}"
                                    class="w-full px-3 py-2 apple-input rounded-xl text-white">
                            </div>

                            <div class="grid grid-cols-2 gap-3">
                                <div>
                                    <label class="block text-gray-400 mb-1">Emoji Icono</label>
                                    <input type="text" id="cat-icon" required placeholder="🚗"
                                        value="${escapeHTML(isEdit ? editingCat.icon : '🏷️')}"
                                        class="w-full px-3 py-2 apple-input rounded-xl text-white text-center">
                                </div>
                                <div>
                                    <label class="block text-gray-400 mb-1">Color Acento</label>
                                    <input type="color" id="cat-color"
                                        value="${isEdit ? editingCat.color : '#0A84FF'}"
                                        class="w-full h-9 p-1 apple-input rounded-xl cursor-pointer">
                                </div>
                            </div>

                            <div class="grid grid-cols-2 gap-3">
                                <div>
                                    <label class="block text-gray-400 mb-1">Tipo</label>
                                    <select id="cat-type" class="w-full px-3 py-2 apple-input rounded-xl text-white">
                                        <option value="expense" ${isEdit && editingCat.type === 'expense' ? 'selected' : ''}>Gasto</option>
                                        <option value="income" ${isEdit && editingCat.type === 'income' ? 'selected' : ''}>Ingreso</option>
                                    </select>
                                </div>
                                <div>
                                    <label class="block text-gray-400 mb-1">Grupo 50/30/20</label>
                                    <select id="cat-group" class="w-full px-3 py-2 apple-input rounded-xl text-white">
                                        <option value="needs" ${isEdit && editingCat.group === 'needs' ? 'selected' : ''}>Necesidades (50%)</option>
                                        <option value="wants" ${isEdit && editingCat.group === 'wants' ? 'selected' : ''}>Deseos (30%)</option>
                                        <option value="savings" ${isEdit && editingCat.group === 'savings' ? 'selected' : ''}>Ahorro (20%)</option>
                                    </select>
                                </div>
                            </div>

                            <div>
                                <label class="block text-gray-400 mb-1">Presupuesto Objetivo Mensual (€)</label>
                                <input type="number" step="0.01" min="0" id="cat-budget" placeholder="0"
                                    value="${isEdit ? editingCat.budget : 0}"
                                    class="w-full px-3 py-2 apple-input rounded-xl text-white font-mono">
                            </div>

                            <div class="pt-3 flex justify-between gap-2">
                                ${isEdit ? `<button type="button" onclick="app.deleteCategory('${editingCat.id}')" class="px-3 py-2 rounded-xl bg-apple-red/20 text-apple-red hover:bg-apple-red/30">Eliminar</button>` : '<div></div>'}
                                <div class="flex gap-2">
                                    <button type="button" onclick="app.closeModal()" class="px-3 py-2 rounded-xl bg-white/10 text-gray-300">Cancelar</button>
                                    <button type="submit" class="px-4 py-2 rounded-xl bg-apple-blue hover:bg-blue-600 text-white font-medium">Guardar</button>
                                </div>
                            </div>
                        </form>
                    </div>
                `;
  }

  editCategoryModal(id) {
    const cat = this.db.categories.find((c) => c.id === id);
    if (cat) this.openCategoryModal(cat);
  }

  async saveCategory(e, existingId) {
    e.preventDefault();
    const name = document.getElementById('cat-name').value.trim();
    const icon = (document.getElementById('cat-icon').value || '🏷️').trim().slice(0, 32);
    const colorInput = document.getElementById('cat-color').value;
    const color = /^#[0-9a-fA-F]{6}$/.test(colorInput) ? colorInput : '#0A84FF';
    const type = document.getElementById('cat-type').value;
    const group = document.getElementById('cat-group').value;
    const budget = Money.round(Number(document.getElementById('cat-budget').value));

    if (!name || name.length > 100) {
      this.showToast('El nombre debe tener entre 1 y 100 caracteres.', 'error');
      return;
    }
    if (!Number.isFinite(budget) || budget < 0) {
      this.showToast('El presupuesto debe ser cero o un importe positivo.', 'error');
      return;
    }
    if (!['income', 'expense'].includes(type) || !['needs', 'wants', 'savings'].includes(group)) {
      this.showToast('Selecciona un tipo y un grupo válidos.', 'error');
      return;
    }
    if (
      this.db.categories.some(
        (c) =>
          c.id !== existingId && c.name.toLocaleLowerCase('es-ES') === name.toLocaleLowerCase('es-ES'),
      )
    ) {
      this.showToast('Ya existe una categoría con ese nombre.', 'error');
      return;
    }

    if (existingId) {
      const idx = this.db.categories.findIndex((c) => c.id === existingId);
      if (idx < 0) return;
      this.db.categories[idx] = { id: existingId, name, icon, color, type, group, budget };
      this.showToast('Categoría actualizada.', 'success');
    } else {
      this.db.categories.push({
        id: `cat_${crypto.randomUUID()}`,
        name,
        icon,
        color,
        type,
        group,
        budget,
      });
      this.showToast('Categoría creada.', 'success');
    }
    this.closeModal();
    this.renderAll();
    await this.saveData({ silent: true });
  }

  async deleteCategory(id) {
    const usedCount = this.db.transactions.filter((t) => t.category === id).length;
    const loanCount = (this.db.loans || []).filter((loan) => loan.category === id).length;
    let detail = usedCount ? ` Hay ${usedCount} movimiento(s) asociados; quedarán sin categoría.` : '';
    if (loanCount)
      detail += ` Hay ${loanCount} préstamo(s) que usan esta categoría; sus cuotas quedarán sin categoría.`;
    if (!confirm('¿Eliminar esta categoría?' + detail)) return;
    (this.db.loans || []).forEach((loan) => {
      if (loan.category === id) loan.category = '';
    });
    this.loansVersion = (this.loansVersion || 0) + 1;
    this.db.categories = this.db.categories.filter((c) => c.id !== id);
    this.closeModal();
    this.renderAll();
    await this.saveData();
  }

  setMonthlySummaryRange(range) {
    this.monthlySummaryRange = range;
    this.renderMonthlySummaryTab();
    const scroller = document.querySelector('#tab-monthly-summary .ms-scroll');
    if (scroller) scroller.scrollTop = 0;
  }

  updateMonthlySummaryRangeButtons() {
    const current = this.monthlySummaryRange ?? 12;
    document.querySelectorAll('#ms-range-group button').forEach((button) => {
      const active = Number(button.dataset.range) === current;
      button.setAttribute('aria-pressed', String(active));
      button.classList.toggle('bg-apple-blue', active);
      button.classList.toggle('text-white', active);
      button.classList.toggle('text-gray-400', !active);
    });
  }

  renderMonthlySummaryTab() {
    this.updateMonthlySummaryRangeButtons();
    this.renderMonthlySummary();
  }

  renderMonthlySummary() {
    const tbody = document.getElementById('analysis-monthly-summary-tbody');
    const emptyState = document.getElementById('analysis-monthly-summary-empty');
    tbody.innerHTML = '';

    const transactions = this.getBalanceTransactions().filter(
      (t) => typeof t.date === 'string' && /^\d{4}-\d{2}-\d{2}/.test(t.date),
    );

    if (transactions.length === 0) {
      emptyState.classList.remove('hidden');
      return;
    }
    emptyState.classList.add('hidden');

    const monthlyTotals = new Map();
    transactions.forEach((tx) => {
      const monthKey = tx.date.slice(0, 7);
      if (!monthlyTotals.has(monthKey)) {
        monthlyTotals.set(monthKey, { income: 0, expense: 0 });
      }
      const totals = monthlyTotals.get(monthKey);
      const amount = cents(tx.amount);
      if (tx.type === 'income') totals.income = (cents(totals.income) + amount) / 100;
      else totals.expense = (cents(totals.expense) + amount) / 100;
    });

    // Meses mostrados: desde el primer mes con movimientos propios (las cuotas de préstamos no
    // alargan el historial hacia atrás) hasta el mes en curso. Los meses futuros no aparecen.
    const currentMonthKey = this.monthKeyFromDate(new Date());
    const ownMonthKeys = transactions
      .map((tx) => String(tx.date || '').slice(0, 7))
      .filter((key) => /^\d{4}-\d{2}$/.test(key) && key <= currentMonthKey)
      .sort();
    const firstMonth = ownMonthKeys.length ? ownMonthKeys[0] : currentMonthKey;
    const lastMonth = currentMonthKey;
    const [firstYear, firstMonthNumber] = firstMonth.split('-').map(Number);
    const [lastYear, lastMonthNumber] = lastMonth.split('-').map(Number);
    const allMonths = [];
    let year = firstYear;
    let month = firstMonthNumber;
    while (year < lastYear || (year === lastYear && month <= lastMonthNumber)) {
      allMonths.push(`${year}-${String(month).padStart(2, '0')}`);
      month++;
      if (month > 12) {
        month = 1;
        year++;
      }
    }

    const monthNames = [
      'enero',
      'febrero',
      'marzo',
      'abril',
      'mayo',
      'junio',
      'julio',
      'agosto',
      'septiembre',
      'octubre',
      'noviembre',
      'diciembre',
    ];
    let cumulativeBalance = sum(this.p.accounts, (a) => a.opening) / 100;
    const rows = allMonths
      .map((monthKey) => {
        const totals = monthlyTotals.get(monthKey) || { income: 0, expense: 0 };
        const monthlyBalance = (cents(totals.income) - cents(totals.expense)) / 100;
        cumulativeBalance = (cents(cumulativeBalance) + cents(monthlyBalance)) / 100;
        const [rowYear, rowMonth] = monthKey.split('-').map(Number);
        return {
          monthKey,
          label: `${monthNames[rowMonth - 1][0].toUpperCase()}${monthNames[rowMonth - 1].slice(1)} ${rowYear}`,
          income: totals.income,
          expense: totals.expense,
          monthlyBalance,
          cumulativeBalance,
        };
      })
      .reverse();

    // Periodo mostrado: últimos 6 o 12 meses, o todo el histórico. El balance acumulado
    // siempre se calcula desde el primer mes, aunque solo se muestren los últimos.
    const rangeSetting = this.monthlySummaryRange ?? 12;
    const visibleRows = rangeSetting > 0 ? rows.slice(0, rangeSetting) : rows;
    const rangeNote = document.getElementById('ms-range-note');
    const included = this.months(rangeSetting, true).filter((r) => r.used);
    let line = $('ms-averages');
    if (!line) {
      line = document.createElement('div');
      line.id = 'ms-averages';
      rangeNote.after(line);
    }
    line.textContent = included.length
      ? 'Gasto medio ' +
        amt(PeriodReport.summarize(included).expense) +
        ' · Balance medio ' +
        amt(PeriodReport.summarize(included).balance) +
        ' · ' +
        included.length +
        ' meses (incluye el actual si tiene datos)'
      : '';
    if (rangeNote) {
      const baseText = 'Ingresos, gastos, balance mensual y balance acumulado hasta cada mes.';
      rangeNote.textContent =
        visibleRows.length < rows.length
          ? `${baseText} Mostrando ${visibleRows.length} de ${rows.length} meses.`
          : `${baseText} Mostrando ${rows.length} ${rows.length === 1 ? 'mes' : 'meses'}.`;
    }

    visibleRows.forEach((row) => {
      const tr = document.createElement('tr');
      tr.className = 'hover:bg-white/5 transition';
      const monthlyClass =
        row.monthlyBalance > 0
          ? 'text-apple-green'
          : row.monthlyBalance < 0
            ? 'text-apple-red'
            : 'text-gray-300';
      const cumulativeClass =
        row.cumulativeBalance > 0
          ? 'text-apple-green'
          : row.cumulativeBalance < 0
            ? 'text-apple-red'
            : 'text-gray-300';
      tr.innerHTML = `
                        <td class="p-3 text-white font-medium whitespace-nowrap">${escapeHTML(row.label)}</td>
                        <td class="p-3 text-right text-apple-green font-mono whitespace-nowrap">${this.formatCurrency(row.income)}</td>
                        <td class="p-3 text-right text-apple-red font-mono whitespace-nowrap">${this.formatCurrency(row.expense)}</td>
                        <td class="p-3 text-right ${monthlyClass} font-mono font-semibold whitespace-nowrap">${this.formatCurrency(row.monthlyBalance)}</td>
                        <td class="p-3 text-right ${cumulativeClass} font-mono font-semibold whitespace-nowrap">${this.formatCurrency(row.cumulativeBalance)}</td>
                    `;
      tbody.appendChild(tr);
    });
  }

  renderAnalysisTab() {
    const [y, m] = this.selectedMonth.split('-').map(Number);

    // MoM
    const prevMonthDate = new Date(y, m - 2, 1);
    const prevMStr = this.monthKeyFromDate(prevMonthDate);

    // YoY
    const prevYearDate = new Date(y - 1, m - 1, 1);
    const prevYStr = this.monthKeyFromDate(prevYearDate);

    const currentTxs = this.getTransactionsForMonth(this.selectedMonth);
    const prevMTxs = this.getTransactionsForMonth(prevMStr);
    const prevYTxs = this.getTransactionsForMonth(prevYStr);

    const currentExp = Money.total(
      currentTxs.filter((t) => t.type === 'expense'),
      (t) => Number(t.amount),
    );
    const prevMExp = Money.total(
      prevMTxs.filter((t) => t.type === 'expense'),
      (t) => Number(t.amount),
    );
    const prevYExp = Money.total(
      prevYTxs.filter((t) => t.type === 'expense'),
      (t) => Number(t.amount),
    );

    const momDiff = currentExp - prevMExp;
    const momPct = this.percentChange(currentExp, prevMExp);

    const yoyDiff = currentExp - prevYExp;
    const yoyPct = this.percentChange(currentExp, prevYExp);

    // Average daily spend: elapsed days for the current month, all days for a closed month.
    const daysInMonth = new Date(y, m, 0).getDate();
    const now = new Date();
    const isCurrentMonth = now.getFullYear() === y && now.getMonth() + 1 === m;
    const daysToDivide = isCurrentMonth ? now.getDate() : daysInMonth;
    const dailyAvg = currentExp / Math.max(1, daysToDivide);

    document.getElementById('mom-diff-amount').innerText =
      `${momDiff >= 0 ? '+' : ''}${this.formatCurrency(momDiff)}`;
    document.getElementById('mom-diff-percent').innerText =
      momPct === null
        ? `Sin gastos en ${this.monthLabelLong(prevMStr)} para comparar`
        : `${momPct >= 0 ? '+' : ''}${momPct.toFixed(1)}% respecto a ${this.monthLabelLong(prevMStr)}`;
    document.getElementById('mom-diff-percent').className =
      `text-xs mt-1 ${momPct === null ? 'text-gray-400' : momDiff <= 0 ? 'text-apple-green' : 'text-apple-red'}`;

    document.getElementById('yoy-diff-amount').innerText =
      `${yoyDiff >= 0 ? '+' : ''}${this.formatCurrency(yoyDiff)}`;
    document.getElementById('yoy-diff-percent').innerText =
      yoyPct === null
        ? `Sin gastos en ${this.monthLabelLong(prevYStr)} para comparar`
        : `${yoyPct >= 0 ? '+' : ''}${yoyPct.toFixed(1)}% respecto a ${this.monthLabelLong(prevYStr)}`;
    document.getElementById('yoy-diff-percent').className =
      `text-xs mt-1 ${yoyPct === null ? 'text-gray-400' : yoyDiff <= 0 ? 'text-apple-green' : 'text-apple-red'}`;

    document.getElementById('daily-avg-spend').innerText = `${this.formatCurrency(dailyAvg)} / día`;

    // Cierre estimado, comparación con la media de 3 meses y gasto fijo/variable
    const setText = (id, text) => {
      const el = document.getElementById(id);
      if (el) el.textContent = text;
    };
    const setTone = (id, tone) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.classList.remove('text-white', 'text-apple-green', 'text-apple-red', 'text-gray-400');
      el.classList.add(tone);
    };
    const forecast = this.getMonthExpenseForecast(this.selectedMonth);
    // Gasto fijo mensual (prorrateado) del mes seleccionado, para explicar la diferencia con lo que se cobra de verdad.
    const proratedMonthly = this.getRecurringSummary(new Date(y, m, 0)).prorated.expense.monthly;
    if (forecast.status === 'current') {
      this.setProrationNotice('forecast-proration', {
        mode: 'charged',
        amount: forecast.proratedCharged,
        count: forecast.proratedCount,
        equivalent: forecast.proratedEquivalent,
        fallbackMonthly: proratedMonthly,
      });
      setText('forecast-amount', this.formatCurrency(forecast.projected));
      setText(
        'forecast-note',
        `Día ${forecast.elapsed} de ${forecast.daysInMonth}: realizado ${this.formatCurrency(forecast.total)} · pendiente y estimado ${this.formatCurrency(forecast.projected - forecast.total)}.`,
      );
    } else if (forecast.status === 'closed') {
      this.setProrationNotice('forecast-proration', null);
      setText('forecast-amount', this.formatCurrency(forecast.total));
      setText('forecast-note', 'Mes cerrado: gasto real.');
    } else {
      this.setProrationNotice('forecast-proration', null);
      setText('forecast-amount', '—');
      setText('forecast-note', 'Mes futuro: todavía no hay datos.');
    }

    const previousTotals = [1, 2, 3]
      .map((offset) =>
        Money.total(
          this.getTransactionsForMonth(this.monthKeyFromDate(new Date(y, m - 1 - offset, 1))).filter(
            (t) => t.type === 'expense',
          ),
          (t) => Number(t.amount),
        ),
      )
      .filter((total) => total > 0);
    if (forecast.status === 'future') {
      setText('avg3-amount', '—');
      setText('avg3-note', 'Mes futuro: todavía no hay datos.');
      setTone('avg3-amount', 'text-white');
    } else if (previousTotals.length === 0) {
      setText('avg3-amount', '—');
      setText('avg3-note', 'Sin gastos en los 3 meses anteriores para comparar.');
      setTone('avg3-amount', 'text-white');
    } else {
      const average = Money.divide(
        Money.total(previousTotals, (v) => v),
        previousTotals.length,
      );
      const compared = forecast.status === 'current' ? forecast.projected : currentExp;
      const diff = compared - average;
      const pct = (diff / average) * 100;
      setText(
        'avg3-amount',
        `${diff > 0 ? '+' : diff < 0 ? '−' : ''}${this.formatCurrency(Math.abs(diff))}`,
      );
      setText(
        'avg3-note',
        `${pct >= 0 ? '+' : ''}${pct.toFixed(1)}% frente a la media de ${previousTotals.length} ${previousTotals.length === 1 ? 'mes' : 'meses'} (${this.formatCurrency(average)})${forecast.status === 'current' ? ', usando el cierre estimado' : ''}.`,
      );
      setTone('avg3-amount', diff > 0 ? 'text-apple-red' : diff < 0 ? 'text-apple-green' : 'text-white');
    }

    const fixedSpent = Money.total(
      currentTxs.filter((t) => t.type === 'expense' && this.isRecurringTx(t)),
      (t) => Number(t.amount),
    );
    const variableSpent = Money.add(currentExp, -fixedSpent);
    const proratedTxs = currentTxs.filter(
      (t) => t.type === 'expense' && this.isRecurringTx(t) && this.getTxPeriodMonths(t) > 1,
    );
    this.setProrationNotice('fixed-variable-proration', {
      mode: 'charged',
      count: proratedTxs.length,
      amount: Money.total(proratedTxs, (t) => Number(t.amount)),
      equivalent: Money.total(proratedTxs, (t) => Money.monthly(t.amount, 0, this.getTxPeriodMonths(t))),
      fallbackMonthly: currentExp > 0 ? proratedMonthly : 0,
    });
    const fixedShare = currentExp > 0 ? (fixedSpent / currentExp) * 100 : 0;
    const fixedBar = document.getElementById('fixed-variable-bar');
    if (fixedBar) fixedBar.style.width = `${Math.max(0, Math.min(100, fixedShare))}%`;
    if (currentExp > 0) {
      setText('fixed-variable-amount', `${this.formatCurrency(fixedSpent)} fijo`);
      setText(
        'fixed-variable-note',
        `${fixedShare.toFixed(0)}% del gasto del mes · variable ${this.formatCurrency(variableSpent)}.`,
      );
    } else {
      setText('fixed-variable-amount', '—');
      setText('fixed-variable-note', 'Sin gastos en el mes seleccionado.');
    }

    this.updateAnalysisRangeButtons();
    this.renderTopExpenses(currentTxs);
    this.renderLoanAnalysisPanel();

    // Render the four financial analysis charts
    this.renderAnalysisCharts();

    // Render Variance Table
    const tbody = document.getElementById('analysis-variance-tbody');
    tbody.innerHTML = '';

    this.db.categories
      .filter((c) => c.type === 'expense' && Number(c.budget) > 0)
      .forEach((cat) => {
        const spent = Money.total(
          currentTxs.filter((t) => t.category === cat.id && t.type === 'expense'),
          (t) => Number(t.amount),
        );
        const budget = Number(cat.budget);
        const diff = budget - spent;

        const tr = document.createElement('tr');
        tr.className = 'hover:bg-white/5 transition';
        tr.innerHTML = `
                        <td class="p-3 text-white font-medium"><span class="mr-1">${escapeHTML(cat.icon)}</span> ${escapeHTML(cat.name)}</td>
                        <td class="p-3 text-right text-gray-400 font-mono">${this.formatCurrency(budget)}</td>
                        <td class="p-3 text-right text-white font-mono">${this.formatCurrency(spent)}</td>
                        <td class="p-3 text-right font-mono font-semibold ${diff >= 0 ? 'text-apple-green' : 'text-apple-red'}">
                            ${diff >= 0 ? '+' : ''}${this.formatCurrency(diff)}
                        </td>
                        <td class="p-3 text-center">
                            <span class="px-2 py-0.5 rounded text-[10px] font-semibold ${diff >= 0 ? 'bg-apple-green/20 text-apple-green' : 'bg-apple-red/20 text-apple-red'}">
                                ${diff >= 0 ? 'En Rango' : 'Excedido'}
                            </span>
                        </td>
                    `;
        tbody.appendChild(tr);
      });
  }

  setAnalysisRange(range) {
    this.analysisRange = range;
    this.updateAnalysisRangeButtons();
    this.renderAnalysisCharts();
  }

  updateAnalysisRangeButtons() {
    const current = this.analysisRange ?? 12;
    document.querySelectorAll('#analysis-range-group button').forEach((button) => {
      const active = Number(button.dataset.range) === current;
      button.setAttribute('aria-pressed', String(active));
      button.classList.toggle('bg-apple-blue', active);
      button.classList.toggle('text-white', active);
      button.classList.toggle('text-gray-400', !active);
    });
  }

  renderTopExpenses(currentTxs) {
    const tbody = document.getElementById('analysis-top-expenses-tbody');
    const empty = document.getElementById('analysis-top-expenses-empty');
    if (!tbody || !empty) return;
    tbody.innerHTML = '';
    const newestFirst = this.getNewestFirstComparator();
    const top = currentTxs
      .filter((t) => t.type === 'expense')
      .sort((a, b) => Number(b.amount) - Number(a.amount) || newestFirst(a, b))
      .slice(0, 5);
    empty.classList.toggle('hidden', top.length > 0);
    const recurrenceLabels = { monthly: 'Mensual', annual: 'Anual' };
    top.forEach((tx) => {
      const cat = this.db.categories.find((c) => c.id === tx.category) || {
        icon: '🏷️',
        name: 'General',
      };
      const badgeLabel = tx.loanId ? 'Préstamo' : recurrenceLabels[tx.recurrence];
      const badge = badgeLabel
        ? `<span class="ml-2 px-1.5 py-0.5 rounded bg-white/10 text-gray-400 text-[10px]">${badgeLabel}</span>`
        : '';
      const tr = document.createElement('tr');
      tr.className = 'hover:bg-white/5 transition';
      tr.innerHTML = `
                        <td class="p-3 text-white font-medium">${escapeHTML(tx.concept)}${badge}</td>
                        <td class="p-3 text-gray-300"><span class="mr-1">${escapeHTML(cat.icon)}</span> ${escapeHTML(cat.name)}</td>
                        <td class="p-3 text-gray-400 whitespace-nowrap">${escapeHTML(formatDateDisplay(tx.date))}</td>
                        <td class="p-3 text-right font-mono text-apple-red whitespace-nowrap">${this.formatCurrency(tx.amount)}</td>
                    `;
      tbody.appendChild(tr);
    });
  }

  renderAnalysisCharts() {
    const monthNames = [
      'Ene',
      'Feb',
      'Mar',
      'Abr',
      'May',
      'Jun',
      'Jul',
      'Ago',
      'Sep',
      'Oct',
      'Nov',
      'Dic',
    ];
    const [selectedYear, selectedMonthNumber] = this.selectedMonth.split('-').map(Number);
    const selectedDate = new Date(selectedYear, selectedMonthNumber - 1, 1);
    const formatMonth = (date) =>
      `${monthNames[date.getMonth()]} ${date.getFullYear().toString().slice(-2)}`;
    const sumType = (txs, type) =>
      Money.total(
        txs.filter((tx) => tx.type === type),
        (tx) => Number(tx.amount || 0),
      );
    const monthRecords = (date) => {
      const key = this.monthKeyFromDate(date);
      const txs = this.getTransactionsForMonth(key);
      const income = sumType(txs, 'income');
      const expenses = sumType(txs, 'expense');
      return {
        key,
        date,
        txs,
        income,
        expenses,
        balance: Money.add(income, -expenses),
        savingsRate: income > 0 ? (Money.add(income, -expenses) / income) * 100 : null,
      };
    };
    const baseOptions = {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: {
          labels: { color: '#8E8E93', font: { size: 11 }, usePointStyle: true, pointStyle: 'circle' },
        },
        tooltip: {
          callbacks: {
            label: (context) =>
              `${context.dataset.label}: ${context.parsed.y === null ? 'No disponible' : this.formatCurrency(context.parsed.y)}`,
          },
        },
      },
      scales: {
        x: {
          grid: { display: false },
          ticks: { color: '#8E8E93', font: { size: 10 }, maxRotation: 0, autoSkip: true },
        },
        y: {
          grid: { color: 'rgba(255,255,255,0.05)' },
          ticks: {
            color: '#8E8E93',
            font: { size: 10 },
            callback: (value) => this.formatCurrency(value),
          },
        },
      },
    };
    const destroyChart = (key) => {
      if (this.charts[key]) {
        this.charts[key].destroy();
        delete this.charts[key];
      }
    };
    const makeLineDataset = (label, data, color, fill = false) => ({
      label,
      data,
      borderColor: color,
      backgroundColor: fill ? `${color}20` : color,
      borderWidth: 2,
      pointRadius: 3,
      pointHoverRadius: 5,
      tension: 0.3,
      fill,
      spanGaps: false,
    });

    // Periodo de los gráficos de evolución: 6 o 12 meses, o todo el histórico hasta el mes seleccionado.
    const rangeSetting = this.analysisRange ?? 12;
    const datedKeys = this.getAllTransactions()
      .map((tx) => String(tx.date || '').slice(0, 7))
      .filter((key) => /^\d{4}-\d{2}$/.test(key))
      .sort();
    const earliestKey = datedKeys.length ? datedKeys[0] : this.selectedMonth;
    const [earliestYear, earliestMonth] = earliestKey.split('-').map(Number);
    const spanToEarliest = (selectedYear - earliestYear) * 12 + selectedMonthNumber - earliestMonth + 1;
    const visibleMonths =
      rangeSetting > 0 ? rangeSetting : spanToEarliest > 0 ? Math.min(spanToEarliest, 600) : 12;

    // 1. Monthly income, expenses and net balance for the months in the selected range.
    const visibleRecords = [];
    for (let i = visibleMonths - 1; i >= 0; i--)
      visibleRecords.push(monthRecords(new Date(selectedYear, selectedMonthNumber - 1 - i, 1)));
    destroyChart('analysisCashflow');
    this.charts.analysisCashflow = new Chart(
      document.getElementById('chart-analysis-cashflow').getContext('2d'),
      {
        type: 'line',
        data: {
          labels: visibleRecords.map((r) => formatMonth(r.date)),
          datasets: [
            makeLineDataset(
              'Ingresos',
              visibleRecords.map((r) => r.income),
              '#30D158',
            ),
            makeLineDataset(
              'Gastos',
              visibleRecords.map((r) => r.expenses),
              '#FF453A',
            ),
            makeLineDataset(
              'Balance mensual',
              visibleRecords.map((r) => r.balance),
              '#0A84FF',
            ),
          ],
        },
        options: baseOptions,
      },
    );

    // 2. Expenses by category in the selected month, sorted from highest to lowest.
    const currentTxs = this.getTransactionsForMonth(this.selectedMonth);
    const categoryTotals = this.db.categories
      .filter((c) => c.type === 'expense')
      .map((category) => ({
        name: `${category.icon || '🏷️'} ${category.name}`,
        total: Money.total(
          currentTxs.filter((tx) => tx.type === 'expense' && tx.category === category.id),
          (tx) => Number(tx.amount || 0),
        ),
        color: category.color || '#0A84FF',
      }))
      .filter((item) => item.total > 0)
      .sort((a, b) => b.total - a.total);
    destroyChart('analysisCategories');
    const categoryCanvas = document.getElementById('chart-analysis-categories');
    const categoryData = categoryTotals.length
      ? categoryTotals
      : [{ name: 'Sin gastos registrados', total: 0, color: 'rgba(255,255,255,0.18)' }];
    // Importe de cada categoría a la derecha de su barra (se reserva el margen necesario).
    const chartTheme = this.getChartTheme();
    const valueLabelFont =
      '600 11px -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif';
    const measureContext = document.createElement('canvas').getContext('2d');
    measureContext.font = valueLabelFont;
    const widestLabel = Math.max(
      0,
      ...categoryData
        .filter((item) => item.total > 0)
        .map((item) => measureContext.measureText(this.formatCurrency(item.total)).width),
    );
    const barValueLabels = {
      id: 'barValueLabels',
      afterDatasetsDraw: (chart) => {
        const { ctx } = chart;
        ctx.save();
        ctx.font = valueLabelFont;
        ctx.fillStyle = this.getChartTheme().text; // se lee al dibujar: siempre el tema actual
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        chart.getDatasetMeta(0).data.forEach((bar, index) => {
          const value = Number(chart.data.datasets[0].data[index]);
          if (value > 0) ctx.fillText(this.formatCurrency(value), bar.x + 8, bar.y);
        });
        ctx.restore();
      },
    };
    this.charts.analysisCategories = new Chart(categoryCanvas.getContext('2d'), {
      type: 'bar',
      plugins: [barValueLabels],
      data: {
        labels: categoryData.map((item) => item.name),
        datasets: [
          {
            label: 'Gasto',
            data: categoryData.map((item) => item.total),
            backgroundColor: categoryData.map((item) => item.color),
            borderRadius: 5,
            borderSkipped: false,
          },
        ],
      },
      options: {
        ...baseOptions,
        indexAxis: 'y',
        layout: { padding: { right: Math.ceil(widestLabel) + 16 } },
        plugins: {
          ...baseOptions.plugins,
          legend: { display: false },
          tooltip: {
            callbacks: { label: (context) => `Gasto: ${this.formatCurrency(context.parsed.x)}` },
          },
        },
        scales: {
          x: {
            beginAtZero: true,
            grid: { color: chartTheme.grid },
            ticks: {
              color: chartTheme.muted,
              font: { size: 10 },
              callback: (value) => this.formatCurrency(value),
            },
          },
          y: { grid: { display: false }, ticks: { color: chartTheme.label, font: { size: 10 } } },
        },
      },
    });

    // 3. Savings rate; months with no income are null rather than misleadingly shown as 0%.
    destroyChart('analysisSavingsRate');
    this.charts.analysisSavingsRate = new Chart(
      document.getElementById('chart-analysis-savings-rate').getContext('2d'),
      {
        type: 'line',
        data: {
          labels: visibleRecords.map((r) => formatMonth(r.date)),
          datasets: [
            makeLineDataset(
              'Tasa de ahorro',
              visibleRecords.map((r) => r.savingsRate),
              '#BF5AF2',
              true,
            ),
            {
              label: 'Meta 20%',
              data: visibleRecords.map(() => 20),
              borderColor: '#8E8E93',
              backgroundColor: 'transparent',
              borderDash: [6, 6],
              borderWidth: 1.5,
              pointRadius: 0,
              pointHoverRadius: 0,
              tension: 0,
              fill: false,
            },
          ],
        },
        options: {
          ...baseOptions,
          plugins: {
            ...baseOptions.plugins,
            tooltip: {
              callbacks: {
                label: (context) =>
                  `${context.dataset.label}: ${context.parsed.y === null ? 'No disponible (sin ingresos)' : `${context.parsed.y.toFixed(1)}%`}`,
              },
            },
          },
          scales: {
            ...baseOptions.scales,
            y: {
              ...baseOptions.scales.y,
              ticks: { color: '#8E8E93', font: { size: 10 }, callback: (value) => `${value}%` },
            },
          },
        },
      },
    );

    // 4. Cumulative net balance from the first recorded transaction through the selected month.
    const validDates = this.getAllTransactions()
      .map((tx) => String(tx.date || '').slice(0, 7))
      .filter((key) => /^\d{4}-\d{2}$/.test(key))
      .sort();
    const firstKey = validDates.length ? validDates[0] : this.selectedMonth;
    const [firstYear, firstMonth] = firstKey.split('-').map(Number);
    const cumulativeRecords = [];
    let runningBalance = 0;
    const calculatedMonthCount = (selectedYear - firstYear) * 12 + selectedMonthNumber - firstMonth + 1;
    if (calculatedMonthCount <= 0) {
      cumulativeRecords.push({ ...monthRecords(selectedDate), cumulative: 0 });
    } else {
      const monthCount = Math.min(calculatedMonthCount, 600);
      for (let i = 0; i < monthCount; i++) {
        const date = new Date(firstYear, firstMonth - 1 + i, 1);
        const record = monthRecords(date);
        runningBalance = Money.add(runningBalance, record.balance);
        cumulativeRecords.push({ ...record, cumulative: runningBalance });
      }
    }
    const shownCumulative =
      rangeSetting > 0 ? cumulativeRecords.slice(-rangeSetting) : cumulativeRecords;
    destroyChart('analysisCumulative');
    this.charts.analysisCumulative = new Chart(
      document.getElementById('chart-analysis-cumulative').getContext('2d'),
      {
        type: 'line',
        data: {
          labels: shownCumulative.map((r) => formatMonth(r.date)),
          datasets: [
            makeLineDataset(
              'Balance acumulado',
              shownCumulative.map((r) => r.cumulative),
              '#FF9F0A',
              true,
            ),
          ],
        },
        options: baseOptions,
      },
    );

    const rangeNote = document.getElementById('analysis-range-note');
    if (rangeNote)
      rangeNote.textContent =
        rangeSetting > 0
          ? `Últimos ${rangeSetting} meses hasta el periodo seleccionado.`
          : 'Todo el histórico hasta el periodo seleccionado.';
    const cumulativeNote = document.getElementById('analysis-cumulative-note');
    if (cumulativeNote)
      cumulativeNote.textContent = `Balance neto acumulado desde el primer mes con movimientos${rangeSetting > 0 ? ` (se muestran los últimos ${rangeSetting} meses)` : ''}.`;
  }

  renderInsightsTab() {
    const currentTxs = this.getTransactionsForMonth(this.selectedMonth);
    const income = Money.total(
      currentTxs.filter((t) => t.type === 'income'),
      (t) => Number(t.amount),
    );
    const expenses = Money.total(
      currentTxs.filter((t) => t.type === 'expense'),
      (t) => Number(t.amount),
    );

    const netBalance = this.totalCash() / 100;

    // Health Score Calculation (0 - 100)
    const hasMonthlyData = currentTxs.length > 0;
    let score = hasMonthlyData ? 70 : 0;
    const savingsRate =
      income > 0 ? (Money.add(income, -expenses) / income) * 100 : expenses > 0 ? -100 : 0;

    if (hasMonthlyData) {
      if (savingsRate >= 20) score += 15;
      else if (savingsRate < 0) score -= 25;
    }

    const runwayMonths = expenses > 0 ? Math.max(0, netBalance / expenses) : 0;
    if (hasMonthlyData && expenses > 0) {
      if (runwayMonths >= 6) score += 15;
      else if (runwayMonths < 3) score -= 10;
    }

    // Peso de las cuotas de préstamos sobre los ingresos del mes (referencia orientativa: 30-35%).
    // Se usa el importe mensual equivalente (las cuotas no mensuales se prorratean entre 12 meses), igual que en Análisis.
    const [loanRefYear, loanRefMonth] = this.selectedMonth.split('-').map(Number);
    const loanSeriesForRatio = this.getLoanSeries(new Date(loanRefYear, loanRefMonth, 0));
    const loanMonthTotal = Money.total(loanSeriesForRatio, (item) => item.monthlyAmount);
    const loanProratedForRatio = loanSeriesForRatio.filter((item) => item.periodMonths > 1);
    const loanProratedText = this.prorationText({
      mode: 'prorated',
      type: 'expense',
      monthly: Money.total(loanProratedForRatio, (item) => item.monthlyAmount),
      count: loanProratedForRatio.length,
    });
    const loanRatio = income > 0 && loanMonthTotal > 0 ? (loanMonthTotal / income) * 100 : null;
    if (hasMonthlyData && loanRatio !== null) {
      if (loanRatio > 35) score -= 15;
      else if (loanRatio > 30) score -= 5;
    }

    score = hasMonthlyData ? Math.max(10, Math.min(100, Math.round(score))) : 0;
    document.getElementById('health-score-num').innerText = score;

    let desc = 'Registra movimientos del mes para calcular un indicador orientativo.';
    if (hasMonthlyData) {
      desc = 'Indicador aproximado basado únicamente en los movimientos registrados.';
      if (score > 80)
        desc =
          'Los movimientos registrados muestran una tasa de ahorro favorable. Comprueba también tus saldos reales y obligaciones.';
      else if (score < 50)
        desc = 'Los movimientos registrados muestran un margen ajustado o un déficit mensual.';
    }
    document.getElementById('health-score-description').innerText = desc;
    document.getElementById('insight-runway-months').innerText =
      expenses > 0 ? `${runwayMonths.toFixed(1)} Meses` : 'Sin gastos';

    // Proyección anual: recurrentes activos (fijos) + media mensual de lo no recurrente (variable).
    const [selYear, selMonth] = this.selectedMonth.split('-').map(Number);
    const recurringSummary = this.getRecurringSummary(new Date(selYear, selMonth, 0));
    const variableAverage = this.getVariableMonthlyAverage();
    const variableNet = Money.add(variableAverage.income, -variableAverage.expense);
    const monthlyProjection = Money.add(recurringSummary.net, variableNet);
    const annualSavingsProj = monthlyProjection * 12;
    const signedCurrency = (value) => `${value < 0 ? '−' : '+'}${this.formatCurrency(Math.abs(value))}`;
    const annualElement = document.getElementById('insight-annual-savings');
    annualElement.innerText = `${annualSavingsProj < 0 ? '−' : ''}${this.formatCurrency(Math.abs(annualSavingsProj))}`;
    annualElement.classList.remove('text-apple-green', 'text-apple-red', 'text-white');
    annualElement.classList.add(
      annualSavingsProj > 0
        ? 'text-apple-green'
        : annualSavingsProj < 0
          ? 'text-apple-red'
          : 'text-white',
    );
    const annualNote = document.getElementById('insight-annual-note');
    if (recurringSummary.series.length === 0 && variableAverage.months === 0) {
      annualNote.textContent = 'Sin datos suficientes para proyectar.';
    } else {
      const monthsText = variableAverage.months === 1 ? '1 mes' : `${variableAverage.months} meses`;
      annualNote.textContent = `Fijos recurrentes ${signedCurrency(recurringSummary.net)}/mes + variables ${signedCurrency(variableNet)}/mes (media de ${monthsText}${variableAverage.partial ? ', mes en curso incompleto' : ''}).`;
    }

    this.setProrationNotice('insight-annual-proration', {
      mode: 'summary',
      expenseMonthly: recurringSummary.prorated.expense.monthly,
      expenseCount: recurringSummary.prorated.expense.count,
      incomeMonthly: recurringSummary.prorated.income.monthly,
      incomeCount: recurringSummary.prorated.income.count,
    });

    const dueItems = this.getRecurringDue(new Date());
    this.renderRecurringPanel(recurringSummary, dueItems);

    // Recommendations list
    const recList = document.getElementById('insights-recommendations-list');
    recList.innerHTML = '';

    const recommendations = [];

    if (income > 0 && savingsRate < 15) {
      recommendations.push({
        title: 'Optimización de Ahorro',
        text: `Tu tasa de ahorro actual es de ${savingsRate.toFixed(1)}%. Intenta automatizar la transferencia del 20% de tu nómina el primer día del mes.`,
        type: 'warning',
      });
    }

    if (expenses > 0 && runwayMonths < 3) {
      recommendations.push({
        title: 'Cobertura teórica baja',
        text: `Según el balance acumulado de los movimientos registrados, la cobertura estimada equivale a ${runwayMonths.toFixed(1)} meses de gastos. No equivale a un cálculo bancario de liquidez.`,
        type: 'danger',
      });
    }

    const overdueItems = dueItems.filter((item) => item.overdue);
    if (overdueItems.length > 0) {
      const names = overdueItems
        .slice(0, 3)
        .map((item) => item.tx.concept)
        .join(', ');
      recommendations.push({
        title: 'Recurrentes pendientes de registrar',
        text: `${overdueItems.length === 1 ? 'Hay 1 pago o cobro recurrente' : `Hay ${overdueItems.length} pagos o cobros recurrentes`} cuya fecha ya pasó y no aparece registrado este ciclo: ${names}${overdueItems.length > 3 ? '…' : ''}. Regístralos para que los cálculos sean exactos.`,
        type: 'warning',
      });
    }

    // Préstamos: endeudamiento, finalizaciones próximas y coste financiero alto.
    if (loanRatio !== null && loanRatio > 30) {
      recommendations.push({
        title: loanRatio > 35 ? 'Endeudamiento elevado' : 'Endeudamiento en el límite',
        text: `Las cuotas de préstamos suman ${this.formatCurrency(loanMonthTotal)} al mes, un ${loanRatio.toFixed(0)}% de tus ingresos del mes.${loanProratedText ? ' ' + loanProratedText : ''} Como referencia orientativa, conviene no superar el 35% (idealmente el 30%).`,
        type: loanRatio > 35 ? 'danger' : 'warning',
      });
    }
    const loanToday = new Date();
    const loanTodayISO = this.localDateInputValue(loanToday);
    const loanSoonISO = this.localDateInputValue(
      new Date(loanToday.getFullYear(), loanToday.getMonth() + 3, loanToday.getDate()),
    );
    (this.db.loans || []).forEach((loan) => {
      const settlement = this.getLoanSettlement(loan, loanTodayISO);
      const recentLimitISO = this.localDateInputValue(
        new Date(loanToday.getFullYear(), loanToday.getMonth() - 3, loanToday.getDate()),
      );
      if (settlement && settlement.done && settlement.date >= recentLimitISO && settlement.savings > 0) {
        const freed = Money.monthly(loan.installmentAmount, loan.extraPerInstallment, loan.frequency);
        recommendations.push({
          title: `Liquidaste «${loan.name}»`,
          text: `Pagaste ${this.formatCurrency(settlement.amount + settlement.fee)} en lugar de las ${settlement.avoidedCount} cuotas pendientes (${this.formatCurrency(settlement.avoidedAmount)}), un ahorro de ${this.formatCurrency(settlement.savings)}. Además liberas unos ${this.formatCurrency(freed)} al mes: buen momento para destinarlos a ahorro.`,
          type: 'info',
        });
      }
      const stats = this.getLoanStats(loan, loanTodayISO);
      if (stats.status !== 'active') return;
      const monthlyEquivalent = Money.monthly(
        loan.installmentAmount,
        loan.extraPerInstallment,
        loan.frequency,
      );
      if (stats.lastDate <= loanSoonISO) {
        recommendations.push({
          title: `«${loan.name}» termina pronto`,
          text: `Su última cuota es en ${this.monthLabelLong(stats.lastDate.slice(0, 7))}. A partir de entonces liberarás unos ${this.formatCurrency(monthlyEquivalent)} al mes: buen momento para destinarlos a ahorro.`,
          type: 'info',
        });
      }
      const costRate = loan.apr > 0 ? loan.apr : loan.interestRate;
      if (costRate >= 10 && stats.remaining.length > 6) {
        recommendations.push({
          title: `Coste financiero alto en «${loan.name}»`,
          text: `Tiene un tipo del ${costRate}% y te quedan ${stats.remaining.length} cuotas (${this.formatCurrency(stats.remainingAmount)}). Valora una amortización anticipada o refinanciarlo si encuentras mejores condiciones.`,
          type: 'warning',
        });
      }
    });

    // Check categories exceeding budget
    this.db.categories.forEach((cat) => {
      const catSpent = Money.total(
        currentTxs.filter((t) => t.category === cat.id && t.type === 'expense'),
        (t) => Number(t.amount),
      );
      if (cat.budget > 0 && catSpent > cat.budget) {
        recommendations.push({
          title: `Presupuesto superado en ${cat.name}`,
          text: `Has gastado ${this.formatCurrency(catSpent)} frente a un límite de ${this.formatCurrency(cat.budget)}.`,
          type: 'warning',
        });
      }
    });

    if (recommendations.length === 0) {
      recommendations.push({
        title: hasMonthlyData ? 'Seguimiento financiero' : 'Datos insuficientes',
        text: hasMonthlyData
          ? 'Continúa registrando todos tus ingresos y gastos. Contrasta este resumen con los saldos reales de tus cuentas antes de tomar decisiones.'
          : 'Añade movimientos al mes seleccionado para obtener recomendaciones contextualizadas.',
        type: 'info',
      });
    }

    recommendations.forEach((r) => {
      const item = document.createElement('div');
      let iconColor = 'text-apple-blue bg-apple-blue/10 border-apple-blue/20';
      if (r.type === 'warning')
        iconColor = 'text-apple-orange bg-apple-orange/10 border-apple-orange/20';
      if (r.type === 'danger') iconColor = 'text-apple-red bg-apple-red/10 border-apple-red/20';

      item.className = `p-4 rounded-xl border ${iconColor} flex items-start gap-3`;
      item.innerHTML = `
                        <i class="fa-solid fa-circle-exclamation text-base mt-0.5"></i>
                        <div>
                            <h4 class="text-xs font-bold text-white mb-0.5">${escapeHTML(r.title)}</h4>
                            <p class="text-xs text-gray-300">${escapeHTML(r.text)}</p>
                        </div>
                    `;
      recList.appendChild(item);
    });
  }

  changePasswordModal() {
    const container = document.getElementById('modal-container');
    container.classList.remove('hidden');

    container.innerHTML = `
                    <div class="glass-panel max-w-sm w-full rounded-3xl p-6 shadow-2xl border border-white/10 space-y-4">
                        <div class="flex items-center justify-between border-b border-white/10 pb-3">
                            <h3 class="text-sm font-bold text-white">Cambiar Contraseña</h3>
                            <button onclick="app.closeModal()" class="text-gray-400 hover:text-white"><i class="fa-solid fa-xmark"></i></button>
                        </div>

                        <div class="space-y-3 text-xs">
                            <div>
                                <label class="block text-gray-400 mb-1">Nueva Contraseña</label>
                                <input type="password" id="new-pass-input" minlength="14" maxlength="1024" autocomplete="new-password" placeholder="Mínimo 14 caracteres..." class="w-full px-3 py-2 apple-input rounded-xl text-white">
                                <p class="text-[10px] text-gray-500 mt-1">Mejor una frase larga, única y difícil de adivinar. No reutilices la contraseña de otros servicios.</p>
                            </div>

                            <div class="pt-3 flex justify-end gap-2">
                                <button type="button" onclick="app.closeModal()" class="px-3 py-2 rounded-xl bg-white/10 text-gray-300">Cancelar</button>
                                <button type="button" onclick="app.applyNewPassword()" class="px-4 py-2 rounded-xl bg-apple-blue text-white font-medium">Actualizar</button>
                            </div>
                        </div>
                    </div>
                `;
  }

  async applyNewPassword() {
    if (this.demo) return this.showToast('La demo no tiene contraseña.', 'info');
    await this.saveQueue;
    const input = document.getElementById('new-pass-input');
    let newPass = input.value;
    const passwordError = this.validateNewPassword(newPass);
    if (passwordError) {
      this.showToast(passwordError, 'error');
      return;
    }
    if (!this.isVaultUnlocked()) {
      this.showToast('La bóveda está bloqueada. Desbloquéala antes de cambiar la contraseña.', 'error');
      return;
    }
    if (
      !confirm(
        'Las copias anteriores seguirán usando su contraseña original. Puedes eliminarlas en Copias y papelera. ¿Cambiar la contraseña?',
      )
    )
      return;
    const oldKey = this.cryptoKey;
    const oldSalt = this.vaultSalt;
    try {
      await this.prepareEncryptionKey(newPass);
      newPass = '';
      input.value = '';
      const saved = await this.saveData({ silent: true });
      if (!saved) throw new Error('No se pudo confirmar el guardado cifrado.');
      this.closeModal();
      this.showToast('Contraseña cambiada y bóveda guardada con la nueva clave.', 'success');
    } catch (e) {
      newPass = '';
      input.value = '';
      this.cryptoKey = oldKey;
      this.vaultSalt = oldSalt;
      await this.saveData({ silent: true });
      this.showToast(
        'No se pudo completar el cambio de contraseña. Se ha restaurado la clave anterior; comprueba que el archivo vinculado se haya guardado.',
        'error',
      );
    }
  }

  async resetVaultData() {
    if (
      !confirm(
        'Se sustituirán todos los datos por una bóveda vacía y se guardará el cambio cifrado. Esta acción no se puede deshacer. ¿Continuar?',
      )
    )
      return;
    this.db = this.getEmptyDefaultDB();
    this._loanTxCache = null;
    this.renderAll();
    const saved = await this.saveData();
    if (saved) this.showToast('Bóveda vaciada y guardada.', 'success');
  }
}

function escapeHTML(value) {
  return String(value ?? '').replace(
    /[&<>\"']/g,
    (char) =>
      ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '\"': '&quot;',
        "'": '&#39;',
      })[char],
  );
}

// Convierte las fechas ISO internas (YYYY-MM-DD) a DD/MM/YYYY para mostrarlas.
function formatDateDisplay(value) {
  const text = String(value ?? '');
  const match = text.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return match ? `${match[3]}/${match[2]}/${match[1]}` : text;
}

function isValidISODate(value) {
  const text = String(value ?? '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  const date = new Date(`${text}T12:00:00`);
  return (
    Number.isFinite(date.getTime()) &&
    date.getFullYear() === Number(text.slice(0, 4)) &&
    date.getMonth() + 1 === Number(text.slice(5, 7)) &&
    date.getDate() === Number(text.slice(8, 10))
  );
}

function safeStorageGet(key) {
  try {
    return localStorage.getItem(key);
  } catch (e) {
    return null;
  }
}

function safeStorageSet(key, value) {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch (e) {
    return false;
  }
}

// Initialize App on Window Load
const $ = (id) => document.getElementById(id),
  esc = escapeHTML,
  uid = () => crypto.randomUUID(),
  moneyFormat = new Intl.NumberFormat('es-ES', {
    style: 'currency',
    currency: 'EUR',
    useGrouping: 'always',
  }),
  amt = (n) => moneyFormat.format(n ? Money.round(n, 0) / 100 : 0),
  today = () => app.localDateInputValue(),
  month = () => today().slice(0, 7),
  dateLabel = (s) => formatDateDisplay(s),
  keyLabel = (k) =>
    new Date(k + '-01T12:00').toLocaleDateString('es-ES', { month: 'short', year: 'numeric' }),
  safeId = (s) => typeof s === 'string' && /^[a-zA-Z0-9_-]{1,140}$/.test(s),
  money = (n) => '<strong class="' + (n < 0 ? 'minus' : 'pos') + '">' + amt(n) + '</strong>',
  btn = (label, action, c = '') =>
    '<button type="button" class="act ' + c + '" onclick="app.' + action + '">' + label + '</button>',
  go = (label, k) => btn(label, "switchTab('" + k + "')"),
  row = (a, b) => '<div class="line"><div>' + a + '</div><div>' + b + '</div></div>',
  box = (title, b, action = '') =>
    '<section class="pane"><div class="cap"><h3>' +
    title +
    '</h3>' +
    action +
    '</div>' +
    b +
    '</section>',
  metric = (label, v, note = '') =>
    '<div class="metric"><small>' + label + '</small><b>' + v + '</b><small>' + note + '</small></div>',
  group = (...a) => '<div class="metrics">' + a.join('') + '</div>',
  note = (t) => '<p class="hint">' + t + '</p>',
  empty = (t) => '<div class="empty">' + t + '</div>',
  opt = (v, t, x) =>
    '<option value="' + esc(v) + '" ' + (v === x ? 'selected' : '') + '>' + esc(t) + '</option>',
  field = (k, l, v = '', type = 'text', extra = '') =>
    '<label>' +
    l +
    '<input required name="' +
    k +
    '" type="' +
    type +
    '" value="' +
    esc(v) +
    '" ' +
    (type === 'number' ? 'step="0.01" max="9999999999" ' : 'maxlength="90" ') +
    extra +
    '></label>',
  select = (n, l, options) =>
    '<label>' + l + '<select name="' + n + '">' + options + '</select></label>';
const menu = [
    ['Día a día'],
    ['home', 'Inicio', 'house'],
    ['transactions', 'Movimientos', 'arrow-right-arrow-left'],
    ['accounts', 'Cuentas', 'wallet'],
    ['calendar', 'Calendario', 'calendar-days'],
    ['categories', 'Presupuestos', 'layer-group'],
    ['Planificación'],
    ['goals', 'Objetivos', 'bullseye'],
    ['loans', 'Préstamos', 'landmark'],
    ['buy', 'Simular compra', 'calculator'],
    ['loan-valuator', 'Financiación', 'scale-balanced'],
    ['Informes'],
    ['averages', 'Medias y tendencias', 'chart-column'],
    ['dashboard', 'Resumen del mes', 'table-columns'],
    ['monthly-summary', 'Historial mensual', 'table-list'],
    ['category-expenses', 'Por categoría', 'shapes'],
    ['analysis', 'Comparativas', 'chart-line'],
    ['wealth', 'Patrimonio', 'gem'],
    ['insights', 'Asistente', 'lightbulb'],
    ['Sistema'],
    ['copies', 'Copias y papelera', 'clock-rotate-left'],
    ['settings', 'Ajustes', 'gear'],
  ],
  PAGES = Object.fromEntries(menu.filter((x) => x[1]));

Object.assign(FinanceApp.prototype, {
  startPlus() {
    $('sections').innerHTML = menu
      .map(([k, t, i]) =>
        t
          ? '<button class="nav-btn" id="nav-' +
            k +
            '" onclick="app.switchTab(\'' +
            k +
            '\')"><i class="fa-solid fa-' +
            i +
            '"></i>' +
            t +
            '</button>'
          : '<small>' + k + '</small>',
      )
      .join('');
    $('nav-home').classList.add('shadow-md');
    $('sections').insertAdjacentHTML(
      'beforebegin',
      '<select id="mobile-nav" aria-label="Secciones" onchange="app.switchTab(this.value)">' +
        menu
          .map(([k, t]) => (t ? opt(k, t, 'home') : '<option disabled>' + k.toUpperCase() + '</option>'))
          .join('') +
        '</select>',
    );
    $('main-viewport').before(Object.assign(document.createElement('div'), { id: 'persistence' }));
    window.addEventListener('beforeunload', (e) => {
      if (this.dirty) {
        e.preventDefault();
        e.returnValue = '';
      }
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && $('modal-container').querySelector('form')) this.closeModal();
    });
    $('persistence').onclick = () => {
      if (this.dirty) this.switchTab('copies');
    };
    this.range = 6;
    this.partial = false;
    Versions.list()
      .then((a) => {
        if (a.length)
          $('vault-auth-forms').insertAdjacentHTML(
            'beforeend',
            '<button type="button" class="text-xs mt-3 text-blue-200" onclick="app.lockedCopies()">Recuperar copia cifrada</button>',
          );
      })
      .catch(() => {});
    this.lastDay = this.localDateInputValue();
    setInterval(() => {
      if (this.isVaultUnlocked() && today() !== this.lastDay) {
        this.lastDay = today();
        this.renderAll();
      }
    }, 30000);
  },
  setupPlus() {
    this.db.plus ??= Ledger.read();
    this.p = this.db.plus;
    this.ledgerEngine.clear();
  },
  status(txt, err = false) {
    $('persistence').textContent = txt;
    $('persistence').className = err ? 'warn' : '';
  },
  archive(...args) {
    return this.vaultStore.archive(...args);
  },
  saveData(...args) {
    return this.vaultStore.saveData(...args);
  },
  commit() {
    this.renderAll();
    return this.saveData({ silent: true });
  },
  paid(...args) {
    return this.loansEngine.paid(...args);
  },
  done(...args) {
    return this.ledgerEngine.done(...args);
  },
  state(...args) {
    return this.ledgerEngine.state(...args);
  },
  mark(id, n) {
    let t = this.db.loans.find((l) => l.id === id),
      i = this.getLoanSchedule(t).find((x) => x.number === n);
    if (i.date > today())
      return this.showToast('La cuota está programada para ' + dateLabel(i.date), 'info');
    this.p.paid['loan_' + id + '_' + n] = !this.paid(t, i, today());
    this.commit();
  },
  autoMode() {
    for (let l of this.db.loans)
      for (let i of this.getLoanSchedule(l))
        if (i.date < today()) this.p.paid['loan_' + l.id + '_' + i.number] = this.paid(l, i, today());
    this.p.auto = !this.p.auto;
    this.commit();
  },
  accountId(...args) {
    return this.ledgerEngine.accountId(...args);
  },
  accountName(...args) {
    return this.ledgerEngine.accountName(...args);
  },
  accountsSelect(x = 'main') {
    return this.p.accounts.map((a) => opt(a.id, a.name, x)).join('');
  },
  balances(...args) {
    return this.ledgerEngine.balances(...args);
  },
  totalCash(...args) {
    return this.ledgerEngine.totalCash(...args);
  },
  months(...args) {
    return this.ledgerEngine.months(...args);
  },
  planned(...args) {
    return this.forecastEngine.planned(...args);
  },
  plan(...args) {
    return this.forecastEngine.plan(...args);
  },
  paintPlus() {
    let k = this.activeTab;
    $('mobile-nav').value = k;
    let root = $('tab-plus'),
      fn = this['view_' + k];
    root.classList.toggle('hidden', !fn);
    $('page-title').textContent = PAGES[k] || 'Inicio';
    if (!fn) return false;
    root.innerHTML = fn.call(this);
    return true;
  },
  chart(rows) {
    if (!rows.length) return empty('Aún no hay meses con datos.');
    let max = Math.max(1, ...rows.flatMap((r) => [r.i, r.e]));
    return (
      '<div class="plot">' +
      rows
        .map(
          (r) =>
            '<div title="' +
            keyLabel(r.k) +
            ' · ' +
            amt(r.i) +
            ' / ' +
            amt(r.e) +
            '"><div><i style="height:' +
            (100 * r.i) / max +
            '%"></i><i style="height:' +
            (100 * r.e) / max +
            '%"></i></div><small>' +
            keyLabel(r.k).replace(' de ', ' ').slice(0, 3) +
            '</small></div>',
        )
        .join('') +
      '</div><div class="legend">● Ingresos <span>● Gastos</span></div>'
    );
  },
  view_home() {
    let z = this.plan(),
      r = this.months(1, true)[0],
      h = this.months(6, false).filter((x) => x.used),
      next = z.a.sort((a, b) => a.date.localeCompare(b.date));
    let salary = this.planned()
      .filter(
        (t) =>
          t.type === 'income' &&
          t.date > today() &&
          t.recurrence === 'monthly' &&
          /nomina|salario|sueldo/i.test(this.normalizeConcept(t.concept)),
      )
      .sort((a, b) => a.date.localeCompare(b.date))[0];
    let daily = '';
    if (salary) {
      let days = Math.max(1, Math.round((Date.parse(salary.date) - Date.parse(today())) / 86400000)),
        cost = sum(
          this.planned().filter((t) => t.date < salary.date && t.type === 'expense'),
          (t) => cents(t.amount),
        );
      daily = note(
        'Hasta la próxima nómina del ' +
          dateLabel(salary.date) +
          ' · ' +
          amt(Math.floor((z.cash - z.reserved - cost) / days)) +
          ' al día para gastos variables, descontando compromisos conocidos.',
      );
    }
    return (
      '<div class="hero"><div><small>Disponible hasta fin de mes</small><h2>' +
      amt(z.available) +
      '</h2><p>' +
      (z.available < 0
        ? 'Las reservas y gastos superan el saldo'
        : amt(Math.floor(z.available / z.days)) + ' al día · ' + z.days + ' días, incluido hoy') +
      '</p></div>' +
      go('Ver calendario →', 'calendar') +
      '</div>' +
      group(
        metric('Saldo actual', amt(z.cash), 'Todas las cuentas'),
        metric('Cierre estimado', amt(z.closing), 'Incluye ingresos previstos'),
        metric('Balance del mes', money(r.i - r.e), keyLabel(month()) + ' · confirmado'),
      ) +
      '<div class="duo">' +
      box(
        'Ingresos y gastos',
        this.chart(this.months(6, true)) +
          row(
            'Gasto medio · ' + h.length + ' meses completos',
            h.length ? amt(PeriodReport.summarize(h).expense) : '—',
          ) +
          row('Balance medio', h.length ? money(PeriodReport.summarize(h).balance) : '—'),
        go('Ver medias', 'averages'),
      ) +
      box(
        'Cómo se calcula',
        row('Saldo actual', amt(z.cash)) +
          row('Reservado para objetivos', amt(-z.reserved)) +
          row('Gastos pendientes', amt(-z.booked - z.due)) +
          row('Variable restante', amt(-z.extra)) +
          daily +
          note(
            'Se excluyen ingresos pendientes. El gasto variable se estima con los tres meses anteriores disponibles o el ritmo actual si no hay historial.',
          ),
        go('Objetivos', 'goals'),
      ) +
      '</div>' +
      box(
        'Agenda de este mes',
        next
          .slice(0, 5)
          .map((t) =>
            row(
              esc(t.concept) +
                '<small>' +
                dateLabel(t.date) +
                ' · ' +
                (t.estimate ? 'Recurrente estimado' : this.state(t)) +
                '</small>',
              money(signed(t)),
            ),
          )
          .join('') || empty('Sin movimientos pendientes.'),
        go('Ver agenda', 'calendar'),
      ) +
      this.alerts()
    );
  },
  alerts() {
    let a = [],
      seen = new Set(),
      last = new Map();
    for (let t of [...this.db.transactions].sort((a, b) => a.date.localeCompare(b.date))) {
      let key = t.type + '|' + this.normalizeConcept(t.concept) + '|' + this.accountId(t),
        id = key + t.date + t.amount;
      if (seen.has(id))
        a.push(
          'Posible duplicado · ' +
            esc(t.concept) +
            ' · ' +
            dateLabel(t.date) +
            ' · ' +
            amt(cents(t.amount)),
        );
      seen.add(id);
      if (this.isRecurringTx(t) && t.type === 'expense') {
        if (last.has(key) && last.get(key) < t.amount && t.date.startsWith(month()))
          a.push(
            esc(t.concept) + ' ha pasado de ' + amt(cents(last.get(key))) + ' a ' + amt(cents(t.amount)),
          );
        last.set(key, t.amount);
      }
    }
    let h = this.months(3, false).filter((r) => r.used),
      now = this.months(1, true)[0],
      avg = PeriodReport.summarize(h).expense;
    if (avg && now.e > avg * 1.1)
      a.push(
        'Gasto del mes un ' +
          Math.round(100 * (now.e / avg - 1)) +
          ' % por encima de la media reciente.',
      );
    for (let t of this.planned())
      if (t.recurrence === 'annual' && t.type === 'expense' && t.date.startsWith(shift(month(), 1)))
        a.push('Próxima renovación · ' + esc(t.concept) + ' · ' + amt(cents(t.amount)));
    return box(
      'Avisos',
      a.slice(-6).map(note).join('') || note('Sin incidencias destacadas en los movimientos.'),
      go('Revisar', 'transactions'),
    );
  },
  view_averages() {
    let rows = this.months(this.range, this.partial),
      h = rows.filter((r) => r.used),
      n = h.length,
      averages = PeriodReport.summarize(h);
    return (
      box(
        'Promedios mensuales',
        '<div class="split">' +
          [6, 12, 0]
            .map((x) =>
              btn(x ? x + ' meses' : 'Todo', 'setRange(' + x + ')', x === this.range ? 'primary' : ''),
            )
            .join('') +
          '<label><input type="checkbox" ' +
          (this.partial ? 'checked' : '') +
          ' onchange="app.partial=this.checked;app.renderAll()"> Incluir mes actual</label></div>' +
          note(
            n +
              ' de ' +
              rows.length +
              ' meses incluidos · ' +
              (rows.length ? keyLabel(rows[0].k) + ' – ' + keyLabel(rows.at(-1).k) : 'Sin historial') +
              '. Se excluyen los meses sin registros salvo que los marques como revisados.',
          ),
      ) +
      group(
        metric('Gasto medio', n ? amt(averages.expense) : '—', 'Por mes'),
        metric('Balance medio', n ? money(averages.balance) : '—', 'Ingresos menos gastos'),
        metric('Ingreso medio', n ? amt(averages.income) : '—', 'Por mes'),
      ) +
      box(
        'Evolución mensual',
        this.chart(h.slice(-12)) +
          note('Gráfico de hasta 12 meses incluidos. El promedio utiliza todo el periodo seleccionado.'),
      ) +
      box(
        'Revisión del historial',
        note(
          'Automático incluye meses con movimientos confirmados. Revisado incluye también meses a cero. Excluir permite omitir meses incompletos. Esta selección afecta a las medias y previsiones.',
        ) +
          '<div class="sc"><table><thead><tr><th>Mes</th><th>Ingresos</th><th>Gastos</th><th>Balance</th><th>Cómputo</th></tr></thead><tbody>' +
          rows
            .reverse()
            .map(
              (r) =>
                '<tr><td>' +
                keyLabel(r.k) +
                '</td><td>' +
                amt(r.i) +
                '</td><td>' +
                amt(r.e) +
                '</td><td>' +
                money(r.i - r.e) +
                '</td><td><select aria-label="Revisión ' +
                r.k +
                '" onchange="app.review(\'' +
                r.k +
                '\',this.value)">' +
                opt('', r.has ? 'Automático' : 'Sin datos', r.state) +
                opt('yes', 'Revisado', r.state) +
                opt('skip', 'Excluir', r.state) +
                '</select></td></tr>',
            )
            .join('') +
          '</tbody></table></div>',
      )
    );
  },
  review(k, v) {
    if (v) this.p.review[k] = v;
    else delete this.p.review[k];
    this.commit();
  },
  setRange(n) {
    this.range = n;
    this.renderAll();
  },

  edit(kind, index = -1) {
    let list = this.p[kind],
      x = list[index] || {},
      d = $('editor'),
      name = field('name', 'Nombre', x.name),
      num = (k, l, min = 0) => field(k, l, (x[k] || 0) / 100, 'number', 'min="' + min + '"'),
      form = '',
      title = '';
    if (kind === 'accounts') {
      title = 'Cuenta';
      form =
        name +
        select(
          'kind',
          'Tipo',
          ['Corriente', 'Ahorro', 'Efectivo', 'Tarjeta', 'Inversión', 'Otra']
            .map((v) => opt(v, v, x.kind))
            .join(''),
        ) +
        num('opening', 'Saldo anterior al primer movimiento (€)', -9999999999);
    }
    if (kind === 'transfers') {
      title = 'Transferencia interna';
      form =
        select('from', 'Desde', this.accountsSelect(x.from)) +
        select('to', 'Hasta', this.accountsSelect(x.to || this.p.accounts[1]?.id)) +
        num('value', 'Importe (€)', 0.01) +
        field('date', 'Fecha', x.date || today(), 'date');
    }
    if (kind === 'goals') {
      title = 'Objetivo de ahorro';
      form =
        name +
        num('target', 'Objetivo (€)', 0.01) +
        num('value', 'Ya reservado (€)') +
        num('monthly', 'Aportación prevista al mes (€)') +
        field('date', 'Fecha objetivo', x.date || shift(month(), 12) + '-01', 'date');
    }
    if (kind === 'assets') {
      title = 'Bien o deuda';
      form =
        name +
        select('kind', 'Tipo', opt('asset', 'Activo', x.kind) + opt('debt', 'Deuda', x.kind)) +
        num('value', 'Valor actual (€)');
    }
    d.innerHTML =
      '<form><h3>' +
      title +
      '</h3>' +
      form +
      '<p class="minus" role="alert"></p><div class="split"><button type="button" class="act" onclick="this.closest(\'dialog\').close()">Cancelar</button><button class="act primary">Guardar</button></div></form>';
    d.querySelector('form').onsubmit = (e) => {
      e.preventDefault();
      let data = Object.fromEntries(new FormData(e.target)),
        warn = (m) => (d.querySelector('p').textContent = m);
      if ('name' in data && !data.name.trim()) return warn('Introduce un nombre.');
      for (let k of ['opening', 'target', 'monthly', 'value']) if (k in data) data[k] = cents(data[k]);
      if (kind === 'transfers' && data.from === data.to)
        return warn('Selecciona dos cuentas distintas.');
      if (kind === 'goals' && data.value > data.target) return warn('La reserva supera el objetivo.');
      let record = { ...data, id: x.id || uid() };
      if (index < 0) list.push(record);
      else list[index] = record;
      d.close();
      this.commit();
    };
    d.showModal();
  },
  remove(kind, i) {
    let id = this.p[kind][i].id;
    if (
      kind === 'accounts' &&
      (id === 'main' ||
        Object.values(this.p.map).includes(id) ||
        this.p.transfers.some((t) => [t.from, t.to].includes(id)))
    )
      return this.showToast('La cuenta principal o con movimientos no se puede eliminar.', 'info');
    if (confirm('¿Eliminar este registro?')) {
      this.p[kind].splice(i, 1);
      this.commit();
    }
  },
  actions(k, i) {
    return (
      btn('Editar', "edit('" + k + "'," + i + ')') + btn('Eliminar', "remove('" + k + "'," + i + ')')
    );
  },
  add(k, label) {
    return btn('+ ' + label, "edit('" + k + "')", 'primary');
  },
  view_accounts() {
    let b = this.balances();
    return (
      box(
        'Mis cuentas',
        note(
          'Los movimientos anteriores se asignan a la cuenta principal. Usa el saldo inicial solo para el dinero anterior al historial. Cambia la cuenta de cada movimiento desde su edición.',
        ) +
          this.p.accounts
            .map((a, i) =>
              row(
                esc(a.name) + '<small>' + esc(a.kind) + ' · inicial ' + amt(a.opening) + '</small>',
                money(b.get(a.id)) +
                  (a.id === 'main'
                    ? btn('Editar', "edit('accounts'," + i + ')')
                    : this.actions('accounts', i)),
              ),
            )
            .join('') +
          row('Saldo conjunto', money(this.totalCash())),
        this.add('accounts', 'Cuenta'),
      ) +
      box(
        'Transferencias',
        note('Mueven dinero entre cuentas sin modificar ingresos ni gastos.') +
          this.p.transfers
            .map((t, i) =>
              row(
                esc(this.p.accounts.find((a) => a.id === t.from)?.name) +
                  ' → ' +
                  esc(this.p.accounts.find((a) => a.id === t.to)?.name) +
                  '<small>' +
                  dateLabel(t.date) +
                  (t.date > today() ? ' · Programada' : '') +
                  '</small>',
                amt(t.value) + this.actions('transfers', i),
              ),
            )
            .reverse()
            .join(''),
        this.p.accounts.length > 1
          ? this.add('transfers', 'Transferencia')
          : note('Añade otra cuenta para transferir.'),
      ) +
      box(
        'Cobro de préstamos',
        note(
          'Se aplica a las cuotas de hoy y futuras. Las anteriores mantienen su estado. Puedes rectificar cada cuota en Préstamos, dentro del calendario de amortización.',
        ) +
          this.db.loans
            .map((l) =>
              row(
                esc(l.name),
                '<select aria-label="Cuenta de cargo" onchange="app.p.map[\'' +
                  l.id +
                  '\']=this.value;app.commit()">' +
                  this.accountsSelect(this.p.map[l.id]) +
                  '</select>',
              ),
            )
            .join(''),
        btn(this.p.auto ? 'Automático · cambiar' : 'Manual · cambiar', 'autoMode()'),
      )
    );
  },
  view_goals() {
    return box(
      'Objetivos de ahorro',
      note(
        'El dinero reservado sigue en tus cuentas, pero se descuenta del disponible. Actualiza la reserva al ahorrar. Las aportaciones previstas no generan movimientos.',
      ) +
        (this.p.goals
          .map((g, i) => {
            let left = g.target - g.value,
              n = Math.max(
                1,
                (+g.date.slice(0, 4) - +month().slice(0, 4)) * 12 +
                  +g.date.slice(5, 7) -
                  +month().slice(5),
              ),
              pct = Math.round((100 * g.value) / g.target);
            return (
              row(
                esc(g.name) +
                  ' · ' +
                  pct +
                  ' %<progress value="' +
                  g.value +
                  '" max="' +
                  g.target +
                  '"></progress><small>' +
                  amt(g.value) +
                  ' de ' +
                  amt(g.target) +
                  '</small>',
                this.actions('goals', i),
              ) +
              note(
                !left
                  ? 'Objetivo alcanzado'
                  : (g.date <= today()
                      ? 'Plazo vencido · faltan ' + amt(left)
                      : amt(Math.ceil(left / n)) + '/mes para el ' + dateLabel(g.date)) +
                      ' · ' +
                      (g.monthly
                        ? 'A ' +
                          amt(g.monthly) +
                          '/mes, llegada en ' +
                          keyLabel(shift(month(), Math.ceil(left / g.monthly)))
                        : 'Sin aportación prevista'),
              )
            );
          })
          .join('') || empty('Crea tu primer objetivo para reservar parte del saldo.')),
      this.add('goals', 'Objetivo'),
    );
  },
  view_calendar() {
    let k = this.selectedMonth,
      days = new Date(+k.slice(0, 4), +k.slice(5), 0).getDate(),
      events = [...this.getBalanceTransactions(), ...this.planned()],
      b = this.totalCash(),
      low = '';
    for (let t of events)
      if (this.done(t) && t.date.slice(0, 7) >= k) b -= signed(t);
      else if (!this.done(t) && t.date.slice(0, 7) < k) b += signed(t);
    let grid =
        '<div class="cal">' +
        ['L', 'M', 'X', 'J', 'V', 'S', 'D'].map((x) => '<small>' + x + '</small>').join('') +
        '<span style="display:contents"></span>',
      agenda = '';
    for (let j = 1; j <= days; j++) {
      let date = k + '-' + String(j).padStart(2, '0'),
        arr = events.filter((t) => t.date === date),
        net = sum(arr, signed);
      b += net;
      if (date >= today() && b < 0 && !low) low = date;
      grid +=
        '<button ' +
        (j === 1
          ? 'style="grid-column-start:' + (((new Date(date + 'T12:00').getDay() + 6) % 7) + 1) + '"'
          : '') +
        ' class="' +
        (date === today() ? 'now' : '') +
        '" title="' +
        amt(b) +
        '" onclick="document.getElementById(\'day' +
        j +
        "')?.scrollIntoView({block:'center'})\">" +
        j +
        (arr.length ? money(net) : '') +
        '</button>';
      if (arr.length)
        agenda +=
          '<div id="day' +
          j +
          '" class="day">' +
          dateLabel(date) +
          ' · saldo previsto ' +
          amt(b) +
          '</div>' +
          arr
            .map((t) =>
              row(
                esc(t.concept) + '<small>' + (t.estimate ? 'Estimado' : this.state(t)) + '</small>',
                money(signed(t)) +
                  (t.estimate
                    ? btn(
                        'Registrar',
                        'registerPlan(' +
                          this.planned().findIndex(
                            (a) => a.estimate && a.date === t.date && a.id === t.id,
                          ) +
                          ')',
                      )
                    : t.loanId
                      ? go('Cuotas', 'loans')
                      : btn('Editar', "editTransactionModal('" + t.id + "')")),
              ),
            )
            .join('');
    }
    return (
      box(
        this.monthLabelLong(k),
        note(
          'Flujo diario conjunto. Los saldos de la agenda suponen el cobro y pago en las fechas indicadas. Recurrencias estimadas hasta 95 días, sin gasto variable adicional.',
        ) +
          (low ? '<p class="minus">Posible saldo negativo el ' + dateLabel(low) + '</p>' : '') +
          grid +
          '</div>',
      ) + box('Agenda', agenda || empty('No hay movimientos este mes.'))
    );
  },
  registerPlan(i) {
    let t = this.planned()[i];
    this.openTransactionModal(null, t);
  },
  view_wealth() {
    let cash = this.totalCash(),
      assets = sum(
        this.p.assets.filter((a) => a.kind === 'asset'),
        (a) => +a.value,
      ),
      debt = sum(
        this.p.assets.filter((a) => a.kind === 'debt'),
        (a) => +a.value,
      ),
      loans = '';
    for (let l of this.db.loans) {
      let s = this.getLoanStats(l);
      if (!s.remaining.length || s.status === 'settled') continue;
      let v = this.p.debt[l.id] ?? cents(s.remainingAmount);
      debt += v;
      loans += row(
        esc(l.name) +
          '<small>' +
          (l.id in this.p.debt
            ? 'Capital manual · actualízalo tras cada pago'
            : 'Provisional · suma de cuotas, incluidos costes') +
          '</small>',
        amt(v) + btn('Capital pendiente', "debtValue('" + l.id + "')"),
      );
    }
    let net = cash + assets - debt;
    return (
      group(
        metric('Patrimonio estimado', money(net)),
        metric('Cuentas y bienes', amt(cash + assets)),
        metric('Deudas', amt(debt)),
      ) +
      box(
        'Otros bienes y deudas',
        note('No vuelvas a sumar cuentas o préstamos ya registrados.') +
          this.p.assets
            .map((a, i) =>
              row(
                esc(a.name),
                money(a.kind === 'asset' ? a.value : -a.value) + this.actions('assets', i),
              ),
            )
            .join('') +
          loans,
        this.add('assets', 'Registro'),
      ) +
      box(
        'Evolución mensual',
        '<div class="trend">' +
          Object.entries(this.p.history)
            .sort()
            .slice(-12)
            .map(
              ([k, v]) =>
                '<span title="' +
                esc(k) +
                ' · ' +
                amt(v) +
                '" style="height:' +
                (Math.abs(v) * 100) / Math.max(1, ...Object.values(this.p.history).map(Math.abs)) +
                '%;background:' +
                (v < 0 ? 'var(--bad)' : 'var(--action)') +
                '"></span>',
            )
            .join('') +
          '</div>' +
          note('Registra una valoración por mes. Volver a registrarla actualiza el mes actual.') +
          Object.entries(this.p.history)
            .sort()
            .reverse()
            .map(([k, v]) => row(esc(k), money(+v)))
            .join(''),
        btn('Registrar este mes', 'saveWorth(' + net + ')'),
      )
    );
  },
  saveWorth(n) {
    this.p.history[month()] = n;
    this.commit();
  },
  debtValue(id) {
    let a = prompt('Capital pendiente en euros. Deja en blanco para estimar por cuotas.');
    if (a === null) return;
    if (!a) delete this.p.debt[id];
    else {
      let n = Number(a.replace(',', '.'));
      if (!Number.isFinite(n) || n < 0) return this.showToast('Importe incorrecto', 'error');
      this.p.debt[id] = cents(n);
    }
    this.commit();
  },
  view_buy() {
    return box(
      '¿Me lo puedo permitir?',
      '<form id="purchase" onsubmit="event.preventDefault();app.simulate()"><div class="metrics">' +
        [
          ['price', 'Precio (€)', 9500],
          ['down', 'Entrada (€)', 2500],
          ['cost', 'Costes anuales (€)', 800],
          ['rate', 'TIN anual (%)', 6],
          ['term', 'Plazo (meses)', 36],
          ['buffer', 'Reserva mínima (€)', 2000],
        ]
          .map(([k, l, v]) => field(k, l, v, 'number', k === 'term' ? 'min="1" max="600"' : 'min="0"'))
          .join('') +
        '</div><button class="act primary">Comparar escenarios</button></form><div id="scenarios"></div>',
      go('Valoración detallada', 'loan-valuator'),
    );
  },
  simulate() {
    let f = Object.fromEntries(new FormData($('purchase'))),
      p = cents(f.price),
      d = cents(f.down),
      n = +f.term,
      r = +f.rate / 1200,
      z = this.plan(),
      h = this.months(6, false).filter((x) => x.used),
      margin = h.length ? PeriodReport.summarize(h).balance : 0,
      c = Money.centsMean(cents(f.cost), 12),
      free = z.cash - z.reserved,
      buffer = cents(f.buffer);
    if (d > p || !Number.isInteger(n) || r > 1 || !p)
      return ($('scenarios').textContent = 'Revisa el precio, la entrada, el tipo y el plazo.');
    let deficit = p + buffer - free;
    $('scenarios').innerHTML =
      note(
        'Ejemplo editable. Saldo sin reservas ' +
          amt(free) +
          ' · ' +
          (h.length
            ? 'balance medio de ' + h.length + ' meses ' + amt(margin)
            : 'sin historial, se supone un balance de 0 €') +
          '. Cuota constante sin comisiones. Los costes anuales se reparten entre 12 meses.',
      ) +
      [
        ['Al contado', p, 0],
        ['En seis meses', p, 6],
        ['Financiación parcial', d, 0],
        ['Financiación total', 0, 0],
      ]
        .map(([label, entry, m]) => {
          let principal = p - entry,
            quote = FinanceMath.quote(principal, new D(f.rate).div(1200), n),
            pay = quote.regular,
            cash = free + m * margin - entry,
            after = margin - pay - c;
          return row(
            label +
              '<small>Cuota ' +
              amt(pay) +
              (quote.last !== pay ? ' · última ' + amt(quote.last) : '') +
              ' · coste de compra ' +
              amt(entry + quote.total) +
              ' · balance mensual posterior ' +
              amt(after) +
              '</small>',
            money(cash) +
              '<small>' +
              (cash < buffer
                ? 'Por debajo de la reserva'
                : after < 0
                  ? 'Déficit mensual'
                  : 'Reserva cubierta') +
              '</small>',
          );
        })
        .join('') +
      note(
        deficit <= 0
          ? 'Ya cubres precio y reserva.'
          : margin > 0
            ? 'Al ritmo actual cubrirías precio y reserva en ' + Math.ceil(deficit / margin) + ' meses.'
            : 'Con el balance actual no se cubre la diferencia.',
      );
  },
  view_copies() {
    setTimeout(() => this.listVersions(), 0);
    return (
      box(
        'Guardado y recuperación',
        note(
          this.demo
            ? 'Demo temporal sin guardado.'
            : 'La copia local depende de este navegador y de la ubicación del HTML. Descarga una copia externa antes de cambiar de equipo. Abrir la versión nueva en el gestor antiguo puede eliminar los campos nuevos.',
        ) +
          btn('Guardar .vault como…', 'saveVaultToFileSavePicker()', 'primary') +
          btn('Reintentar guardado', 'saveData()') +
          btn('Desvincular archivo', 'detach()'),
      ) +
      box(
        'Versiones anteriores',
        note(
          'Hasta 12 instantáneas cifradas de este navegador, incluidas otras bóvedas y versiones con contraseñas anteriores. Descarga la que necesites y ábrela con su contraseña desde la pantalla inicial.',
        ) + '<div id="archives">Consultando…</div>',
        btn('Borrar historial', 'clearArchives()'),
      ) +
      box(
        'Papelera de movimientos',
        this.p.trash
          .map((t, i) =>
            row(
              esc(t.concept) + ' · ' + esc(t.date),
              amt(cents(t.amount)) + btn('Restaurar', 'restore(' + i + ')') + this.actionsTrash(i),
            ),
          )
          .join('') || empty('La papelera está vacía.'),
      )
    );
  },
  actionsTrash(i) {
    return btn('Eliminar', 'purge(' + i + ')');
  },
  restore(i) {
    let t = this.p.trash[i];
    if (this.db.transactions.some((x) => x.id === t.id)) return;
    let a = this.normalizeVaultData({ ...this.db, transactions: [t] }).transactions[0];
    this.db.transactions.push(a);
    this.p.trash.splice(i, 1);
    this.commit();
  },
  purge(i) {
    if (confirm('¿Eliminar de la papelera? Las copias anteriores se conservan.')) {
      this.p.trash.splice(i, 1);
      this.commit();
    }
  },
  detach() {
    this.fileHandle = null;
    this.updateStorageStatus();
    this.commit();
  },
  async listVersions() {
    if (!$('archives')) return;
    try {
      let a = this.demo ? [] : await Versions.list();
      if ($('archives'))
        $('archives').innerHTML =
          a
            .reverse()
            .map((x) =>
              row(
                new Date(x.key).toLocaleString('es-ES'),
                btn('Descargar .vault', 'recover(' + x.key + ')'),
              ),
            )
            .join('') || empty('Aún no hay copias.');
    } catch {
      if ($('archives')) $('archives').textContent = 'Historial no disponible en este navegador.';
    }
  },
  async lockedCopies() {
    let d = $('editor');
    d.innerHTML =
      '<h3>Copias de este navegador</h3>' +
      note('Descarga una versión y ábrela con la contraseña que tenía cuando se guardó.') +
      '<div id="archives"></div><button class="act" onclick="this.closest(\'dialog\').close()">Cerrar</button>';
    d.onclose = () => d.replaceChildren();
    d.showModal();
    await this.listVersions();
  },
  async recover(k) {
    let v = (await Versions.list()).find((x) => x.key === k);
    if (v) this.downloadStringAsFile(v.data, 'Copia_' + k + '.vault');
  },
  async clearArchives() {
    if (!this.demo && confirm('¿Borrar todas las versiones locales anteriores de este navegador?')) {
      await Versions.run('readwrite', (s) => s.clear());
      this.listVersions();
    }
  },
});

let app;
window.onload = function () {
  app = new FinanceApp();
  app.init();
  if (sessionStorage.getItem('demoNext')) {
    sessionStorage.removeItem('demoNext');
    app.loadDemoData();
  }
};
