class Versions {
  static async run(mode, fn) {
    const db = await new Promise((ok, no) => {
      const r = indexedDB.open('gf-versions', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('v', { keyPath: 'key' });
      r.onsuccess = () => ok(r.result);
      r.onerror = no;
    });
    return new Promise((ok, no) => {
      const tx = db.transaction('v', mode),
        store = tx.objectStore('v'),
        req = store.getAllKeys();
      let result;
      req.onsuccess = () => {
        result = fn(
          store,
          req.result.map((key) => ({ key })),
        );
      };
      tx.oncomplete = () => {
        db.close();
        ok(result?.result);
      };
      tx.onabort = () => {
        db.close();
        no(tx.error);
      };
    });
  }
  static async list() {
    let rows;
    await this.run('readonly', (s, a) => {
      rows = a;
    });
    return rows;
  }
  static async get(key) {
    const row = await this.run('readonly', (s) => s.get(key));
    if (!row) return row;
    const data = row.bytes ? CryptoVaultEngine.envelope(row.prefix, row.bytes) : row.data;
    if (
      typeof data !== 'string' ||
      ((row.bytes || row.digest != null) && (await Sync.hash(data)) !== row.digest)
    )
      throw Error('La huella de esta copia ha cambiado.');
    return { key: row.key, data, digest: row.digest };
  }
}
