// Las instantáneas de trabajo se conservan únicamente durante la sesión.
const collections = {
  transactions: 'Movimiento',
  categories: 'Categoría',
  loans: 'Préstamo',
  accounts: 'Cuenta',
  transfers: 'Transferencia',
  goals: 'Objetivo',
  plans: 'Plan de gasto',
  services: 'Suscripción',
  importNames: 'Nombre de extracto',
  assets: 'Patrimonio',
  trash: 'Papelera',
};
const properties = {
  targets: 'Objetivos financieros',
  rules: 'Regla',
  tags: 'Etiquetas',
  checked: 'Conciliación',
  receipts: 'Justificante',
  favorites: 'Filtro guardado',
  map: 'Cuenta asignada',
  pending: 'Confirmación',
  paid: 'Cuota',
  subCharges218: 'Renovación de suscripción',
  early216: 'Fecha de anticipo',
  review: 'Revisión mensual',
  history: 'Valoración patrimonial',
  debt: 'Capital pendiente',
};
const rootKeys = new Set(['categories', 'transactions', 'loans']);
const owner = (db, key) => (rootKeys.has(key) ? db : db.plus);
class Journal {
  constructor(db) {
    this.past = [];
    this.future = [];
    this.base = this.snapshot(db);
  }
  snapshot(db) {
    const out = new Map();
    for (const k of Object.keys(collections)) {
      let i = 0;
      for (const x of owner(db, k)[k]) out.set(k + ':' + x.id, { json: JSON.stringify(x), index: i++ });
    }
    for (const k of Object.keys(properties))
      for (const [id, x] of Object.entries(db.plus[k] || {}))
        out.set(k + ':' + id, { json: JSON.stringify(x) });
    out.set('settings:', { json: JSON.stringify(db.settings) });
    out.set('auto:', { json: JSON.stringify(db.plus.auto) });
    return out;
  }
  capture(db, action = 'Editar') {
    const next = this.snapshot(db),
      diff = [];
    for (const [key, a] of this.base) {
      const b = next.get(key);
      if (a.json !== b?.json) diff.push({ key, a, b });
    }
    for (const [key, b] of next) if (!this.base.has(key)) diff.push({ key, b });
    if (!diff.length) return false;
    this.base = next;
    this.future = [];
    this.past.push(diff);
    if (this.past.length > 50) this.past.shift();
    this.log(db, diff, action);
    return true;
  }
  log(db, diff, action) {
    const details = diff.map(({ key, a, b }) => {
      const [k, id] = key.split(':'),
        before = a ? JSON.parse(a.json) : null,
        after = b ? JSON.parse(b.json) : null;
      const label =
        collections[k] || properties[k] || (k === 'auto' ? 'Confirmación automática' : 'Ajustes');
      const item = after ?? before;
      const fields =
        before && after && typeof before === 'object'
          ? Object.keys({ ...before, ...after }).filter(
              (n) => JSON.stringify(before[n]) !== JSON.stringify(after[n]),
            )
          : [];
      const title = item?.concept || item?.name || item?.date || id || '';
      const amount = (x) =>
        x == null
          ? null
          : typeof x === 'number'
            ? ['history', 'debt'].includes(k)
              ? x
              : null
            : x.amount != null
              ? cents(x.amount)
              : (x.value ??
                x.opening ??
                (x.installmentAmount != null
                  ? cents(x.installmentAmount)
                  : x.budget != null
                    ? cents(x.budget)
                    : null));
      return {
        label,
        title,
        fields,
        op: !a ? 'Alta' : !b ? 'Baja' : 'Edición',
        before: amount(before),
        after: amount(after),
      };
    });
    db.audit.unshift({ time: new Date().toISOString(), action, details });
    db.audit.length = Math.min(250, db.audit.length);
  }
  replay(db, redo) {
    const from = redo ? this.future : this.past,
      to = redo ? this.past : this.future,
      batch = from.at(-1);
    if (!batch) return false;
    const target = redo ? 'b' : 'a',
      insert = [],
      removals = new Map();
    for (const change of batch) {
      const [k, id] = change.key.split(':'),
        v = change[target],
        value = v ? JSON.parse(v.json) : null;
      if (Object.hasOwn(collections, k)) {
        const list = owner(db, k)[k];
        if (!removals.has(list)) removals.set(list, new Set());
        removals.get(list).add(id);
        if (v) insert.push({ list, index: v.index, value });
      } else if (k === 'settings') db.settings = value;
      else if (k === 'auto') db.plus.auto = value;
      else if (v) db.plus[k][id] = value;
      else delete db.plus[k][id];
    }
    // Una sola pasada por colección, incluso al deshacer miles de altas.
    for (const [list, ids] of removals) {
      let n = 0;
      for (const row of list) if (!ids.has(row.id)) list[n++] = row;
      list.length = n;
    }
    for (const { list, index, value } of insert.sort((a, b) => a.index - b.index))
      list.splice(index, 0, value);
    to.push(from.pop());
    this.base = this.snapshot(db);
    this.log(
      db,
      redo ? batch : batch.map((x) => ({ ...x, a: x.b, b: x.a })),
      redo ? 'Rehacer' : 'Deshacer',
    );
    return true;
  }
}
class Schema {
  static steps = [
    {
      label: 'Crear el libro de cuentas',
      apply(db) {
        db.plus ??= Ledger.read();
      },
    },
    {
      label: 'Iniciar el historial y la revisión',
      apply(db) {
        db.audit ??= [];
        db.revision ??= 0;
      },
    },
  ];
  static get version() {
    return this.steps.length + 1;
  }
  static origin(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw))
      throw Error('Datos de bóveda incorrectos.');
    const old = raw.schemaVersion ?? (raw.plus ? 2 : 1);
    if (!Number.isInteger(old) || old < 1 || old > this.version || raw.plus?.version > 2)
      throw Error('Versión incompatible. Actualiza el gestor antes de abrir este archivo.');
    return old;
  }
  static route(raw) {
    return this.steps.slice(this.origin(raw) - 1);
  }
  static migrate(raw) {
    const steps = this.route(raw);
    const next = { ...raw };
    for (const step of steps) step.apply(next);
    next.schemaVersion = this.version;
    if (
      !Number.isSafeInteger(next.revision) ||
      next.revision < 0 ||
      !Array.isArray(next.audit) ||
      next.audit.some(
        (a) => !a || !Array.isArray(a.details) || a.details.some((d) => !d || !Array.isArray(d.fields)),
      )
    )
      throw Error('Historial o revisión no válidos.');
    Integrity.identifiers(next);
    return next;
  }
  static init(db) {
    db.schemaVersion = this.version;
    db.audit ??= [];
    db.revision ??= 0;
  }
}
class Integrity {
  static identifiers(db) {
    for (const k of Object.keys(collections)) {
      const ids = new Set();
      for (const x of owner(db, k)?.[k] || []) {
        if (!x?.id) continue;
        if (ids.has(x.id))
          throw Error('Identificador duplicado en ' + collections[k] + '. Revisa el archivo de origen.');
        ids.add(x.id);
      }
    }
  }
  static check(db) {
    this.identifiers(db);
    const problems = [],
      accounts = new Set(db.plus.accounts.map((a) => a.id)),
      categories = new Map(db.categories.map((c) => [c.id, c.type]));
    const checkAccount = (id) => {
      if (db.plus.map[id] && !accounts.has(db.plus.map[id])) problems.push('Cuenta inexistente · ' + id);
    };
    let volume = 0;
    for (const t of db.transactions) {
      const amount = cents(t.amount);
      if (
        !Number.isSafeInteger(amount) ||
        amount <= 0 ||
        !isValidISODate(t.date) ||
        !['income', 'expense'].includes(t.type)
      )
        throw Error('Movimiento no válido · ' + t.id);
      volume += amount;
      if (categories.get(t.category) !== t.type)
        problems.push('Categoría ausente o incompatible · ' + t.concept);
      checkAccount(t.id);
    }
    for (const l of db.loans) {
      checkAccount(l.id);
      if (categories.get(l.category) !== 'expense')
        problems.push('Revisa la categoría del préstamo · ' + l.name);
      if (!Number.isInteger(l.installments) || l.installments <= 0 || !(l.installmentAmount > 0))
        throw Error('Cuotas incorrectas · ' + l.name);
      const schedule =
        cents(l.installmentAmount) * (l.installments - 1) +
        cents(l.lastInstallmentAmount || l.installmentAmount);
      if (l.totalAmount && schedule !== cents(l.totalAmount))
        problems.push('El total declarado difiere de las cuotas base · ' + l.name);
    }
    for (const a of db.plus.accounts) {
      if (!Number.isSafeInteger(a.opening)) throw Error('Saldo inicial incorrecto');
      volume += Math.abs(a.opening);
    }
    for (const t of db.plus.transfers) {
      if (
        !accounts.has(t.from) ||
        !accounts.has(t.to) ||
        t.to === t.from ||
        !Number.isSafeInteger(t.value) ||
        t.value <= 0 ||
        !isValidISODate(t.date)
      )
        throw Error('Transferencia no válida · ' + t.id);
      volume += t.value;
    }
    for (const asset of db.plus.assets)
      if (
        !['asset', 'debt'].includes(asset.kind) ||
        !Number.isSafeInteger(asset.value) ||
        asset.value < 0
      )
        throw Error('Valor de patrimonio incorrecto');
    for (const category of db.categories)
      if (!Number.isFinite(category.budget) || category.budget < 0)
        throw Error('Presupuesto incorrecto');
    for (const k of ['pending', 'paid'])
      if (Object.values(db.plus[k]).some((v) => typeof v !== 'boolean'))
        throw Error('Estado de pago incorrecto');
    if (!Number.isSafeInteger(volume))
      throw Error('El volumen de importes excede la precisión admitida.');
    for (const g of db.plus.goals)
      if (g.value < 0 || g.value > g.target || g.monthly < 0)
        problems.push('Reserva fuera de rango · ' + g.name);
    return problems;
  }
}
