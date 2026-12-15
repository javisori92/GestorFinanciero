// Modelo de lectura. Los importes de entrada en euros se convierten una vez a céntimos.
class Outlook {
  static ratio(n, d) {
    return d > 0 ? Money.divide(new D(n).times(100), d) : null;
  }
  static options(p = {}) {
    const valid = (k, min, max, base) =>
      Number.isInteger(p[k]) && p[k] >= min && p[k] <= max ? p[k] : base;
    return {
      saving: valid('saving', 0, 100, 20),
      fixed: valid('fixed', 0, 100, 50),
      debt: valid('debt', 0, 100, 30),
      fund: valid('fund', 1, 36, 3),
      alert: valid('alert', 1, 500, 25),
      minimum: valid('minimum', 0, 1000000000, 2000),
    };
  }
  constructor(core) {
    this.c = core;
    this.index = core.ledgerEngine.index();
    this.day = this.index.day;
    this.now = this.day.slice(0, 7);
    this.targets = Outlook.options(core.p.targets);
    this.cash = core.totalCash();
    this.reserved = sum(core.p.goals, (g) => g.value);
    this.history = core.months(24, false).map((r) => this.stats(r));
  }
  stats(r) {
    const tx = this.index.byMonth.get(r.k) || [];
    let loans = 0,
      fixed = 0,
      variable = 0;
    for (const t of tx) {
      if (t.type !== 'expense') continue;
      if (t.loanId) {
        if (t.installment > 0) loans += cents(t.amount);
      } else if (this.c.isRecurringTx(t) || this.c.p.subCharges218?.[t.id]) fixed += cents(t.amount);
      else variable += cents(t.amount);
    }
    return { ...r, loans, fixed, variable };
  }
  autonomy(n) {
    const current = this.index.totals.get(this.now);
    let balance = this.cash - (current?.i || 0) + (current?.e || 0);
    return this.history
      .slice(-n)
      .reverse()
      .map((r, i) => {
        const sample = this.history
          .slice(this.history.length - i - n, this.history.length - i)
          .filter((x) => x.used);
        const avg = Money.centsMean(
          sum(sample, (x) => x.e),
          sample.length,
        );
        const value = r.used && avg ? Money.divide(Math.max(0, balance), avg) : null;
        balance -= r.i - r.e;
        return value;
      })
      .reverse();
  }
  health(n = 6) {
    const rows = this.history.slice(-n).filter((r) => r.used);
    const total = (k) => sum(rows, (r) => r[k]);
    const income = total('i'),
      expenses = total('e');
    const avg = rows.length ? Money.centsMean(expenses, rows.length) : null;
    const liquid = Math.max(0, this.cash - this.reserved);
    const target = avg ? avg * this.targets.fund : null;
    const entries = Object.entries(this.c.p.history)
      .filter(([k, v]) => k <= this.now && Number.isSafeInteger(v))
      .sort(([k], [j]) => k.localeCompare(j));
    const latest = entries.at(-1),
      past = latest && entries.find(([k]) => k === shift(latest[0], -12));
    const change = past ? latest[1] - past[1] : null;
    return {
      count: rows.length,
      income,
      expenses,
      avg,
      liquid,
      target,
      saving: Outlook.ratio(income - expenses, income),
      fixed: Outlook.ratio(total('fixed'), income),
      debt: Outlook.ratio(total('loans'), income),
      runway: avg ? Money.divide(liquid, avg) : null,
      fund: Outlook.ratio(liquid, target),
      latest,
      past,
      change,
      growth: past ? Outlook.ratio(change, past[1]) : null,
    };
  }
  // Agrupa ocurrencias explícitas por mes antes de prolongar las series.
  series() {
    const groups = new Map();
    for (const tx of this.c.db.transactions) {
      if (!this.c.isRecurringTx(tx)) continue;
      const key = JSON.stringify([
        tx.type,
        tx.category,
        tx.recurrence,
        this.c.accountId(tx),
        this.c.normalizeConcept(tx.concept),
      ]);
      const months = groups.get(key) || new Map(),
        k = tx.date.slice(0, 7);
      if (!months.has(k)) months.set(k, []);
      months.get(k).push(tx);
      groups.set(key, months);
    }
    const out = [];
    for (const months of groups.values()) {
      const last = [...months.keys()]
        .filter((k) => k <= this.now)
        .sort()
        .at(-1);
      const annual = months.values().next().value[0].recurrence === 'annual';
      const active = last && last >= shift(this.now, annual ? -24 : -12);
      out.push({ months, annual, last: active ? last : null });
    }
    return out;
  }
  project({ n = 12, spread = 15, shock = 0, shockAt = 1, extraIncome = 0 } = {}) {
    if (
      ![3, 6, 12, 24].includes(n) ||
      ![spread, shock, shockAt, extraIncome].every(Number.isSafeInteger) ||
      spread < 0 ||
      spread > 100 ||
      shock < 0 ||
      extraIncome < 0 ||
      shockAt < 1 ||
      shockAt > n
    )
      throw Error('Revisa los supuestos.');
    const c = this.c,
      base = c.plan(),
      series = this.series(),
      policy = Planning.serviceContext(c);
    const sample = this.history.slice(-6).filter((r) => r.used);
    const normal = Money.centsMean(
      sum(sample, (r) => r.variable),
      sample.length,
    );
    const pending = new Map();
    const renewals = Planning.renovations(c, this.index.day, policy, shift(this.now, n) + '-31');
    for (const t of [...this.index.pending, ...renewals]) {
      const key = t.date.slice(0, 7);
      if (!pending.has(key)) pending.set(key, []);
      pending.get(key).push(t);
    }
    const rows = [],
      balance = { low: base.closing, mid: base.closing, high: base.closing };
    for (let i = 1; i <= n; i++) {
      const k = shift(this.now, i);
      let income = extraIncome,
        fixed = 0,
        loans = 0,
        booked = 0;
      const annual = [];
      const add = (t) => {
        const v = cents(t.amount);
        if (t.type === 'income') income += v;
        else if (t.loanId) loans += v;
        else if (c.isRecurringTx(t) || t.renewal218 || c.p.subCharges218?.[t.id]) {
          fixed += v;
          if (t.recurrence === 'annual') annual.push(t);
        } else booked += v;
      };
      for (const t of pending.get(k) || []) add(t);
      for (const s of series) {
        if (s.months.has(k)) {
          s.last = k;
          continue;
        }
        if (!s.last || (s.annual && s.last.slice(5) !== k.slice(5))) continue;
        for (const t of s.months.get(s.last)) {
          if (t.type === 'expense' && policy.managed.has(Planning.recurrenceKey(c, t))) continue;

          add(t);
        }
      }
      const variable = Math.max(0, normal - booked);
      const reserve = sum(c.p.goals, (g) => Math.min(g.target, g.value + i * g.monthly));
      const scenario = {};
      for (const [id, pct] of [
        ['low', 100 + spread],
        ['mid', 100],
        ['high', 100 - spread],
      ]) {
        const unexpected = id === 'low' && i === shockAt ? shock : 0;
        const estimate = Money.divide(new D(variable).times(pct), 100, 0);
        const expense = fixed + loans + booked + estimate + unexpected;
        const net = income - expense;
        balance[id] += net;
        if (![expense, income, balance[id], balance[id] - reserve].every(Number.isSafeInteger))
          throw Error('Previsión fuera de rango. Reduce los importes o el plazo.');
        scenario[id] = {
          estimate,
          unexpected,
          expense,
          net,
          balance: balance[id],
          free: balance[id] - reserve,
        };
      }
      rows.push({ k, income, fixed, loans, booked, reserve, annual, ...scenario });
    }
    let real = this.cash;
    const past = [
      ...this.history.slice(-6),
      {
        k: this.now,
        i: this.index.totals.get(this.now)?.i || 0,
        e: this.index.totals.get(this.now)?.e || 0,
      },
    ]
      .reverse()
      .map((r) => {
        const value = real;
        real -= r.i - r.e;
        return { k: r.k, value };
      })
      .reverse();
    return { base, rows, past, normal, count: sample.length, hasIncome: rows.some((r) => r.income > 0) };
  }
  anomalies() {
    const rows = this.history.slice(-6).filter((r) => r.used),
      today = +this.day.slice(-2),
      items = [];
    if (rows.length >= 3) {
      const byCategory = (k) => {
        const m = new Map();
        for (const t of this.index.byMonth.get(k) || []) {
          if (t.type !== 'expense' || t.loanId || +t.date.slice(-2) > today) continue;
          m.set(t.category, (m.get(t.category) || 0) + cents(t.amount));
        }
        return m;
      };
      const baseline = rows.map((r) => byCategory(r.k));
      for (const [id, spent] of byCategory(this.now)) {
        const avg = Money.centsMean(
          sum(baseline, (m) => m.get(id) || 0),
          rows.length,
        );
        const diff = spent - avg,
          rate = Outlook.ratio(diff, avg);
        if (diff > 0 && diff >= this.targets.minimum && (!avg || rate >= this.targets.alert))
          items.push({
            id,
            spent,
            avg,
            diff,
            rate,
            name: this.c.db.categories.find((c) => c.id === id)?.name || 'Sin categoría',
          });
      }
    }
    return { items: items.sort((a, b) => b.diff - a.diff), count: rows.length, today };
  }
  ending(n) {
    const end = shift(this.now, n);
    return this.c.db.loans
      .map((l) => ({ loan: l, stats: this.c.getLoanStats(l, this.day) }))
      .filter(
        ({ stats: s }) =>
          s.remaining.length &&
          s.lastDate >= this.day &&
          s.lastDate.slice(0, 7) <= end &&
          s.status !== 'settled',
      )
      .sort((a, b) => a.stats.lastDate.localeCompare(b.stats.lastDate));
  }
}
