// Confirmación local para acciones sensibles. Se verifica la clave de esta sesión,
// incluso si la copia del navegador pertenece a una revisión diferente.
class SecurityUI {
  static async verify(a, password) {
    const key = a.cryptoKey, salt = a.vaultSalt;
    if (!key || !salt || !password) return false;
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const algorithm = { name: 'AES-GCM', iv };
    const proof = await crypto.subtle.encrypt(algorithm, key, new Uint8Array(0));
    const candidate = await CryptoVaultEngine.deriveKey(password, salt);
    try {
      await crypto.subtle.decrypt(algorithm, candidate, proof);
      return key === a.cryptoKey;
    } catch {
      return false;
    }
  }

  static open(a, title, explanation, action) {
    if (a !== app || a._locking || a.checkAutoLock() || !a.isVaultUnlocked()) return;
    if (a.demo) {
      if (typeof action === 'function') return action();
      return a.showToast('La demo no tiene contraseña.', 'info');
    }
    const change = action === 'change', backup = action === 'backup';
    const d = a.work.dialog(title, `
      <form id="secure223">
        <p>${esc(explanation)}</p>
        <label>Contraseña actual<input id="current223" type="password" autocomplete="current-password" required></label>
        ${change ? `<label>Nueva contraseña<input id="new-pass-input" type="password" autocomplete="new-password" minlength="14" maxlength="1024" required></label>
          <label>Repite la nueva contraseña<input id="repeat223" type="password" autocomplete="new-password" maxlength="1024" required></label>
          <p>Usa una frase única de al menos 14 caracteres. Las copias anteriores conservarán su contraseña original.</p>` : ''}
        <button class="act primary" type="submit">${change ? 'Cambiar contraseña' : backup ? 'Preparar y verificar' : 'Confirmar identidad'}</button>
      </form>
      <p role="status" id="secureStatus223"></p>`);
    const form = $('secure223'), status = $('secureStatus223'), key = a.cryptoKey;
    const live = () => a === app && !a._locking && d.open && form === $('secure223') && !a.checkAutoLock();
    d.onclose = () => {
      if (!d.open && form === $('secure223')) {
        form.reset();
        d.replaceChildren();
        d.onclose = null;
      }
    };
    $('current223').focus();
    form.onsubmit = async e => {
      e.preventDefault();
      if (form.inert || !live() || a.cryptoKey !== key) return;
      let current = $('current223').value, next = $('new-pass-input')?.value;
      if (change) {
        const message = a.validateNewPassword(next) ||
          (next !== $('repeat223').value && 'Las nuevas contraseñas no coinciden.') ||
          (next === current && 'Elige una contraseña distinta de la actual.');
        if (message) {
          status.textContent = message;
          return;
        }
      }
      form.inert = true;
      status.textContent = 'Comprobando contraseña…';
      form.reset();
      try {
        if (!await this.verify(a, current)) {
          status.textContent = 'Contraseña actual incorrecta. No se ha realizado ningún cambio.';
          return;
        }
        if (!live()) return;
        await a.saveQueue;
        if (!live() || key !== a.cryptoKey) return;
        if (backup) {
          status.textContent = 'Verificando la copia cifrada…';
          const snapshot = JSON.stringify(a.db);
          const data = await CryptoVaultEngine.encryptJSON(snapshot, null, {key, salt:a.vaultSalt});
          const result = await Recovery.inspect(data, current);
          if (!live()) return;
          if (snapshot !== JSON.stringify(a.db)) throw Error('Los datos han cambiado. Prepara otra copia.');
          form.hidden = true;
          status.textContent = 'Copia descifrada y comprobada en memoria · ' + result.db.transactions.length +
            ' movimientos · ' + result.warnings.length + ' avisos. Comprueba después el archivo descargado desde Copias y papelera.';
          const button = document.createElement('button');
          button.className = 'act primary';
          button.textContent = 'Descargar copia verificada';
          button.id = 'download223';
          button.onclick = () => {
            if (!live()) return;
            a.downloadStringAsFile(data, 'Finanzas_verificada_' + Date.now() + '.vault');
            d.close();
          };
          status.after(button);
          button.focus();
        } else if (change) {
          if (a.dirty || a.sync.conflict) throw Error('Completa el guardado o resuelve el conflicto antes de cambiar la contraseña.');
          status.textContent = 'Preparando el cambio…';
          const salt = crypto.getRandomValues(new Uint8Array(16));
          const newKey = await CryptoVaultEngine.deriveKey(next, salt);
          if (!live() || key !== a.cryptoKey) return;
          if (a.dirty || a.sync.conflict) throw Error('Hay cambios sin guardar. Vuelve a intentarlo.');
          d.inert = true;
          d.oncancel = event => event.preventDefault();
          try {
            a.rotation223 = this.rotate(a, newKey, salt);
            const message = await a.rotation223;
            if (live()) {
              d.close();
              a.showToast(message, a.dirty || !a.localSaved ? 'warning' : 'success');
            }
          } finally {
            a.rotation223 = null;
            d.inert = false;
            d.oncancel = null;
          }
        } else {
          d.close();
          await action();
        }
      } catch (error) {
        if (live()) status.textContent = error.message || 'No se pudo completar la operación.';
      } finally {
        current = next = '';
        form.inert = false;
        if (live() && !form.hidden) $('current223').focus();
      }
    };
  }

  static async rotate(a, newKey, salt) {
    const oldKey = a.cryptoKey, oldSalt = a.vaultSalt, base = a.sync.base;
    a.cryptoKey = newKey;
    a.vaultSalt = salt;
    // Si solo se actualiza un destino, conservar la clave utilizada allí.
    // Una escritura de compensación podría sobrescribir un cambio ajeno.
    let saved = false;
    try {
      saved = await a.saveData({ silent: true, retry: true });
    } catch {
      // Un error posterior a la escritura local también puede dejar dos versiones.
      a.dirty = true;
    }
    if (saved && a.localSaved) return 'Contraseña actualizada. Las copias anteriores conservan la clave original.';
    if (saved) return 'Nueva contraseña en el archivo. La copia local no se ha actualizado.';
    if (a.sync.base !== base) return 'Nueva contraseña en la copia local. Comprueba el archivo vinculado antes de usarlo.';
    a.cryptoKey = oldKey;
    a.vaultSalt = oldSalt;
    throw Error('No se confirmó el cambio. La sesión mantiene la contraseña anterior. Comprueba el guardado y las copias.');
  }
}
