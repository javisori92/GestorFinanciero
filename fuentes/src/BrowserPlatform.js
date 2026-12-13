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

const BrowserPlatform = {
  get canOpen() {
    return window.isSecureContext && typeof window.showOpenFilePicker === 'function';
  },
  get canSave() {
    return window.isSecureContext && typeof window.showSaveFilePicker === 'function';
  },
  open() {
    return window.showOpenFilePicker({
      multiple: false,
      types: [
        { description: 'Bóveda cifrada', accept: { 'application/json': ['.vault', '.enc', '.json'] } },
      ],
    });
  },
  save(suggestedName) {
    return window.showSaveFilePicker({
      suggestedName,
      types: [{ description: 'Bóveda cifrada', accept: { 'application/json': ['.vault'] } }],
    });
  },
  choose(select) {
    const input = document.createElement('input');
    input.type = 'file';
    // En iOS el filtro de extensiones desactiva bóvedas válidas.
    input.onchange = () => {
      if (input.files[0]) select(input.files[0]);
    };
    input.click();
  },
  permission: (handle, mode) => handle.requestPermission({ mode }),
  same: (a, b) => a.isSameEntry(b),
  file: (handle) => handle.getFile(),
  begin: (handle) => handle.createWritable(),
  exclusive: (task) =>
    navigator.locks?.request ? navigator.locks.request('gf-vault-write', task) : task(),
  get: safeStorageGet,
  set: safeStorageSet,
  read: (key) => BrowserPlatform.transaction('local', 'readonly', (s) => s.get(key)),
  put: (key, data) => BrowserPlatform.transaction('local', 'readwrite', (s) => s.put(data, key)),
  remove: (key) => BrowserPlatform.transaction('local', 'readwrite', (s) => s.delete(key)),
  async transaction(area, mode, action) {
    const [name, table, options] = {
      local: ['gf-local-22', 'vault', {}],
      recent: ['gf-recent-23', 'files', { keyPath: 'key' }],
      history: ['gf-versions', 'v', { keyPath: 'key' }],
    }[area];
    const db = await new Promise((ok, no) => {
      const r = indexedDB.open(name, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(table, options);
      r.onsuccess = () => ok(r.result);
      r.onerror = () => no(r.error);
    });
    try {
      return await new Promise((ok, no) => {
        const tx = db.transaction(table, mode);
        let request;
        tx.oncomplete = () => ok(request?.result);
        tx.onabort = () => no(tx.error);
        try {
          request = action(tx.objectStore(table));
        } catch (e) {
          try {
            tx.abort();
          } catch {}
          no(e);
        }
      });
    } finally {
      db.close();
    }
  },
  download(str, filename) {
    const blob = new Blob([str], { type: 'application/octet-stream' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  },
};
const Sync = createSync(BrowserPlatform);
