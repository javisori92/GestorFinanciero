class Conflict extends Error {}
class Sync {
  static key = 'apple_vault_encrypted_v2';
  static token() {
    return safeStorageGet(this.key);
  }
  static async hash(text) {
    const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, '0')).join('');
  }
  static async exclusive(task) {
    return navigator.locks?.request ? navigator.locks.request('gf-vault-write', task) : task();
  }
  static async fileHash(handle) {
    return this.hash(await (await handle.getFile()).text());
  }
  static async writeFile(handle, data, expected) {
    if ((await this.fileHash(handle)) !== expected)
      throw new Conflict('El archivo vinculado ha cambiado.');
    const stream = await handle.createWritable();
    try {
      await stream.write(data);
      if ((await this.fileHash(handle)) !== expected)
        throw new Conflict('Otro programa modificó el archivo durante el guardado.');
      await stream.close();
    } catch (err) {
      try {
        await stream.abort();
      } catch {}
      throw err;
    }
    const hash = await this.hash(data);
    if ((await this.fileHash(handle)) !== hash)
      throw new Conflict('El archivo ha vuelto a cambiar después de escribirlo.');
    return hash;
  }
  static async storage(fn) {
    const db = await new Promise((ok, no) => {
      const r = indexedDB.open('gf-local-22', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('vault');
      r.onsuccess = () => ok(r.result);
      r.onerror = no;
    });
    return new Promise((ok, no) => {
      let t = db.transaction('vault', 'readwrite'),
        request = fn(t.objectStore('vault'));
      t.oncomplete = () => {
        db.close();
        ok(request.result);
      };
      t.onabort = () => {
        db.close();
        no(t.error);
      };
    });
  }
  static async read(token = this.token()) {
    if (!token?.startsWith('idb:')) return token;
    const data = await this.storage((s) => s.get(token));
    if (!data)
      throw Error('No se encuentra la copia local. Abre una versión anterior o tu archivo .vault.');
    return data;
  }
  static async store(data, expected) {
    if (this.token() !== expected) throw new Conflict('Otra pestaña actualizó la copia local.');
    let key = data;
    if (data.length > 2000000 || !safeStorageSet(this.key, data)) {
      key = 'idb:' + crypto.randomUUID();
      await this.storage((s) => s.put(data, key));
      if (this.token() !== expected) {
        await this.storage((s) => s.delete(key));
        throw new Conflict('Otra pestaña actualizó la copia local.');
      }
      if (!safeStorageSet(this.key, key)) {
        await this.storage((s) => s.delete(key));
        throw Error('Almacenamiento local no disponible');
      }
    }
    if (expected?.startsWith('idb:')) await this.storage((s) => s.delete(expected)).catch(() => {});
    return key;
  }
  constructor() {
    this.reset();
  }
  reset() {
    this.base = Sync.token();
    this.file = null;
    this.conflict = '';
  }
  check() {
    if (this.conflict) throw new Conflict(this.conflict);
    if (this.base !== Sync.token()) throw new Conflict('La copia local ha cambiado en otra sesión.');
  }
  async write(data, handle, archive) {
    return Sync.exclusive(async () => {
      this.check();
      if (handle && (await Sync.fileHash(handle)) !== this.file)
        throw new Conflict('Se ha modificado el archivo vinculado desde otra sesión.');
      const old = await Sync.read(this.base);
      if (old) await archive(old);
      this.check();
      let local = false,
        file = false;
      try {
        this.base = await Sync.store(data, this.base);
        local = true;
      } catch (e) {
        if (e instanceof Conflict) throw e;
      }
      if (handle) {
        try {
          this.file = await Sync.writeFile(handle, data, this.file);
          file = true;
        } catch (e) {
          if (e instanceof Conflict) throw e;
        }
      }
      if (!local && !file) await archive(data);
      return { local, file };
    });
  }
}
