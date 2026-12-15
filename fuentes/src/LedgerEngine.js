class LedgerEngine {
  constructor(context) {
    this.ctx = context;
  }
  // Un índice por renderizado. Las listas devueltas son copias para permitir ordenación.
  clear() {
    this.cache = null;
  }
  index() {
    const day = this.ctx.localDateInputValue();
    if (this.cache?.day === day && this.cache.db === this.ctx.db) return this.cache;
    const entries = [],
      pending = [],
      byMonth = new Map(),
      totals = new Map();
    const balances = new Map(this.ctx.p.accounts.map((a) => [a.id, a.opening]));
    for (const t of this.getAllTransactions()) {
      if (!this.done(t, day)) {
        pending.push(t);
        continue;
      }
      const k = t.date.slice(0, 7),
        value = cents(t.amount),
        id = this.accountId(t);
      if (!byMonth.has(k)) {
        byMonth.set(k, []);
        totals.set(k, { i: 0, e: 0 });
      }
      byMonth.get(k).push(t);
      entries.push(t);
      totals.get(k)[t.type === 'income' ? 'i' : 'e'] += value;
      balances.set(id, (balances.get(id) || 0) + (t.type === 'income' ? value : -value));
    }
    for (const t of this.ctx.p.transfers)
      if (t.date <= day) {
        balances.set(t.from, balances.get(t.from) - t.value);
        balances.set(t.to, balances.get(t.to) + t.value);
      }
    return (this.cache = { day, db: this.ctx.db, entries, pending, byMonth, totals, balances });
  }
  getTransactionsForMonth(key) {
    return [...(this.index().byMonth.get(key) || [])];
  }
  getBalanceTransactions() {
    return [...this.index().entries];
  }
  getAllTransactions() {
    const loanTxs = this.ctx.getLoanTransactions();
    return loanTxs.length ? this.ctx.db.transactions.concat(loanTxs) : this.ctx.db.transactions;
  }
  accountId(t) {
    return t.account218 || this.ctx.p.map[t.loanId || t.id] || 'main';
  }
  accountName(t) {
    return this.ctx.p.accounts.find((a) => a.id === this.accountId(t))?.name || 'Principal';
  }
  done(t, day = this.ctx.localDateInputValue()) {
    if (t.estimate || t.preview216 || t.date > day) return false;
    return t.loanId && t.installment > 0
      ? (this.ctx.db.plus?.paid[t.id] ?? this.ctx.db.plus?.auto !== false)
      : !this.ctx.db.plus?.pending[t.id];
  }
  state(t) {
    return this.done(t)
      ? this.ctx.db.plus.checked?.[t.id]
        ? 'Conciliado'
        : 'Confirmado'
      : t.date > this.ctx.localDateInputValue()
        ? 'Programado'
        : t.date < this.ctx.localDateInputValue()
          ? 'Vencido'
          : 'Pendiente';
  }
  balances() {
    return new Map(this.index().balances);
  }
  totalCash() {
    return sum([...this.index().balances.values()], (v) => v);
  }
  months(n, partial) {
    const index = this.index(),
      all = index.totals,
      end = shift(index.day.slice(0, 7), partial ? 0 : -1);
    let first =
      [...all.keys(), ...Object.keys(this.ctx.p.review)]
        .filter((k) => /^\d{4}-(0[1-9]|1[0-2])$/.test(k))
        .sort()[0] || end;
    let start = n ? shift(end, 1 - n) : first,
      rows = [];
    for (let k = start; k <= end && rows.length < 120000; k = shift(k, 1)) {
      let x = all.get(k),
        state = this.ctx.p.review[k],
        used = state === 'yes' || (state !== 'skip' && !!x);
      rows.push({ k, i: x?.i || 0, e: x?.e || 0, used, state, has: !!x });
    }
    return rows;
  }
}
