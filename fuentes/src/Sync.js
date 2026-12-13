class Conflict extends Error {}
function createSync(io) {
  return class Sync {
    static key = 'apple_vault_encrypted_v2';
    static token() {
      return io.get(this.key);
    }
    static async hash(text) {
      const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
      return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, '0')).join('');
    }
    static async exclusive(task) {
      return io.exclusive(task);
    }
    static async fileHash(handle) {
      return this.hash(await (await io.file(handle)).text());
    }
    static async writeFile(handle, data, expected) {
      if ((await this.fileHash(handle)) !== expected)
        throw new Conflict('El archivo vinculado ha cambiado.');
      const stream = await io.begin(handle);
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
    static async read(token = this.token()) {
      if (!token?.startsWith('idb:')) return token;
      const data = await io.read(token);
      if (!data)
        throw Error('No se encuentra la copia local. Abre una versión anterior o tu archivo .vault.');
      return data;
    }
    static async store(data, expected) {
      if (this.token() !== expected) throw new Conflict('Otra pestaña actualizó la copia local.');
      let key = data;
      if (data.length > 2000000 || !io.set(this.key, data)) {
        key = 'idb:' + crypto.randomUUID();
        await io.put(key, data);
        if (this.token() !== expected) {
          await io.remove(key);
          throw new Conflict('Otra pestaña actualizó la copia local.');
        }
        if (!io.set(this.key, key)) {
          await io.remove(key);
          throw Error('Almacenamiento local no disponible');
        }
      }
      if (expected?.startsWith('idb:')) await io.remove(expected).catch(() => {});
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
  };
}
