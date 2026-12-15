class Ledger {
  // Coincidencia de concepto completo: no se confunden comercios o sucursales por subcadenas.
  static conceptKey(value) {
    return value.normalize('NFC').trim().toLowerCase().replace(/\s+/gu, ' ');
  }
  static validConcept(value) {
    return typeof value === 'string' && !!value.trim() && value.length <= 180;
  }
  static read(p = {}) {
    if (!p || typeof p !== 'object' || (p.version && p.version !== 2))
      throw Error('Versión incompatible');
    let data = { version: 2, id: safeId(p.id) ? p.id : uid(), auto: p.auto !== false };
    if (['alpha', 'usage', 'manual'].includes(p.catalog215)) data.catalog215 = p.catalog215;
    for (let k of [
      'targets',
      'rules',
      'tags',
      'checked',
      'receipts',
      'favorites',
      'map',
      'pending',
      'paid',
      'early216',
      'subCharges218',
      'review',
      'history',
      'debt',
    ])
      data[k] = Object.fromEntries(
        Object.entries(p[k] || {}).filter(
          ([a, b]) => safeId(a) && ['string', 'number', 'boolean'].includes(typeof b),
        ),
      );
    for (let k of ['accounts', 'transfers', 'goals', 'assets', 'trash']) {
      let a = p[k] || [];
      if (
        !Array.isArray(a) ||
        a.some(
          (x) =>
            !x ||
            !safeId(x.id) ||
            ['value', 'target', 'monthly', 'opening', 'amount'].some(
              (j) => j in x && !Number.isSafeInteger(cents(x[j])),
            ),
        )
      )
        throw Error('Datos incorrectos');
      data[k] = a;
    }
    for (const key of ['plans', 'services']) {
      const rows = p[key] ?? [];
      if (!Array.isArray(rows) || rows.some((x) => !Planning.check(x, key === 'plans')))
        throw Error('Plan o suscripción incorrectos');
      data[key] = rows;
    }
    const importNames = p.importNames ?? [];
    const originals = new Set();
    if (!Array.isArray(importNames)) throw Error('Nombres de extracto incorrectos.');
    data.importNames = importNames.map((x) => {
      if (!x || !safeId(x.id) || !this.validConcept(x.original) || !this.validConcept(x.name))
        throw Error('Nombre de extracto incorrecto.');
      const key = this.conceptKey(x.original);
      if (originals.has(key)) throw Error('Nombre de extracto duplicado.');
      originals.add(key);
      return { id: x.id, original: x.original, name: x.name };
    });
    if (!data.accounts.length)
      data.accounts.push({ id: 'main', name: 'Cuenta principal', kind: 'Corriente', opening: 0 });
    if (
      !data.accounts.some((a) => a.id === 'main') ||
      data.accounts.some((a) => !Number.isSafeInteger(a.opening)) ||
      data.transfers.some(
        (t) =>
          !isValidISODate(t.date) ||
          !data.accounts.some((a) => a.id === t.from) ||
          !data.accounts.some((a) => a.id === t.to) ||
          t.to === t.from ||
          !Number.isSafeInteger(t.value) ||
          t.value <= 0,
      ) ||
      data.goals.some(
        (g) =>
          !isValidISODate(g.date) ||
          !Number.isSafeInteger(g.target) ||
          !Number.isSafeInteger(g.value) ||
          !Number.isSafeInteger(g.monthly) ||
          g.target <= 0,
      )
    )
      throw Error('Datos de planificación no válidos');
    for (const k of ['rules', 'tags', 'receipts', 'favorites'])
      if (Object.values(data[k]).some((v) => typeof v !== 'string'))
        throw Error('Datos complementarios incorrectos.');
    if (Object.values(data.checked).some((v) => typeof v !== 'boolean'))
      throw Error('Conciliación incorrecta.');
    return data;
  }
}
