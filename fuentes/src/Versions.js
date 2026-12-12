class Versions {
  static async run(mode, fn) {
    const db = await new Promise((ok, no) => {
      const r = indexedDB.open('gf-versions', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('v', { keyPath: 'key' });
      r.onsuccess = () => ok(r.result);
      r.onerror = no;
    });
    return new Promise((ok, no) => {
      let t = db.transaction('v', mode),
        s = t.objectStore('v'),
        r = s.getAll();
      r.onsuccess = () => fn(s, r.result);
      t.oncomplete = () => {
        db.close();
        ok(r.result);
      };
      t.onabort = no;
      t.onerror = no;
    });
  }
  static list() {
    return this.run('readonly', () => {});
  }
}
