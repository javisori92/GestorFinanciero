class Versions {
  static async run(mode, fn) {
    return BrowserPlatform.transaction('history', mode, (store) => {
      const req = store.getAllKeys();
      let result;
      req.onsuccess = () => {
        result = fn(
          store,
          req.result.map((key) => ({ key })),
        );
      };
      return {
        get result() {
          return result?.result;
        },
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
