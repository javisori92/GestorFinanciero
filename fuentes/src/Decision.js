class Decision {
  static cost(x, n) {
    const { price, down, term, rate, fees, insurance, maintenance, fuel, other, resale } = x;
    if (
      ![price, down, fees, insurance, maintenance, fuel, other, resale].every(
        (v) => Number.isSafeInteger(v) && v >= 0 && v <= 1e11,
      ) ||
      price < down ||
      !Number.isInteger(n) ||
      n < 1 ||
      n > 600 ||
      !Number.isInteger(term) ||
      term < 1 ||
      term > 600 ||
      !Number.isFinite(rate) ||
      rate < 0 ||
      rate > 100
    )
      throw Error('Revisa los importes, el plazo y la entrada. La entrada no puede superar el precio.');
    const r = new D(rate).div(1200),
      principal = price - down;
    const quote = FinanceMath.quote(principal, r, term);
    let debt = principal,
      paid = 0;
    for (let i = 1; i <= Math.min(term, n) && debt > 0; i++) {
      const due = Money.round(new D(debt).times(r.plus(1)), 0);
      const payment = i === term ? due : Math.min(due, quote.regular);
      paid += payment;
      debt = due - payment;
    }
    const interest = paid + debt - principal;
    const annual = insurance + maintenance + other + 12 * fuel;
    const running = Money.divide(annual * n, 12, 0);
    const total = price + fees + interest + running - resale;
    return {
      total,
      monthly: Money.divide(total, n, 0),
      initial: down + fees,
      regular: quote.regular,
      burden: quote.regular + Money.divide(annual, 12, 0),
      running,
      interest,
      debt,
      depreciation: price - resale,
      paid,
    };
  }
  static report(c, k) {
    const { day, byMonth } = c.ledgerEngine.index();
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(k) || k > day.slice(0, 7) || k < '1902-01')
      throw Error('Mes fuera de rango');
    const read = (key, until) => {
      const tx = (byMonth.get(key) || []).filter((t) => +t.date.slice(-2) <= until);
      let income = 0,
        expense = 0;
      for (const t of tx)
        if (t.type === 'income') income += cents(t.amount);
        else expense += cents(t.amount);
      return {
        key,
        tx,
        income,
        expense,
        net: income - expense,
        known: !!tx.length || c.p.review[key] === 'yes',
      };
    };
    const rows = Array.from({ length: 12 }, (_, i) => {
      const m = shift(k, i - 11),
        until = m === day.slice(0, 7) ? +day.slice(-2) : 31;
      return [read(m, until), read(shift(m, -12), until)];
    });
    const current = rows.at(-1)[0],
      previous = rows.at(-1)[1];
    const days = Array.from(
      { length: new Date(Date.parse(shift(k, 1) + '-01') - 86400000).getUTCDate() },
      (_, i) => ({ date: k + '-' + String(i + 1).padStart(2, '0'), amount: 0, tx: [] }),
    );
    const buckets = new Map(),
      names = new Map(c.db.categories.map((x) => [x.id, x.name]));
    for (const t of current.tx) {
      const d = days[+t.date.slice(-2) - 1];
      if (!d) continue;
      d.tx.push(t);
      if (t.type === 'expense') d.amount += cents(t.amount);
      const id = t.type + ':' + t.category;
      if (!buckets.has(id))
        buckets.set(id, {
          name: names.get(t.category) || 'Sin categoría',
          type: t.type,
          amount: 0,
          tx: [],
        });
      const b = buckets.get(id);
      b.amount += cents(t.amount);
      b.tx.push(t);
    }
    return {
      rows,
      days,
      current,
      previous,
      flows: [...buckets.values()].sort((a, b) => b.amount - a.amount),
    };
  }
}
