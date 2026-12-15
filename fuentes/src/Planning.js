class Planning {
  static valid(d) {
    return (
      typeof d === 'string' &&
      /^[1-9]\d{3}-\d\d-\d\d$/.test(d) &&
      Number.isFinite(Date.parse(d)) &&
      new Date(d).toISOString().slice(0, 10) === d
    );
  }
  static check(x, plan) {
    if (
      !x ||
      !safeId(x.id) ||
      typeof x.name !== 'string' ||
      !x.name.trim() ||
      x.name.length > 150 ||
      !Number.isSafeInteger(x.value) ||
      x.value < 1 ||
      x.value > 1e11 ||
      !this.valid(x.start) ||
      x.start > '9900-12-31' ||
      x.start < '1900-01-01'
    )
      return false;
    return plan
      ? ['week', 'month', 'quarter', 'year', 'project'].includes(x.period) &&
          this.valid(x.end) &&
          x.end >= x.start &&
          typeof x.roll === 'boolean' &&
          (!x.category || safeId(x.category)) &&
          typeof x.tag === 'string' &&
          x.tag.length <= 90
      : ['monthly', 'annual'].includes(x.period) &&
          typeof x.active === 'boolean' &&
          (x.cancelFrom == null || this.serviceDate(x.cancelFrom)) &&
          (!x.source || safeId(x.source)) &&
          Number.isSafeInteger(x.previous) &&
          x.previous >= 0;
  }
  static serviceDate(d) {
    return this.valid(d) && d >= '1900-01-01' && d <= '9900-12-31';
  }
  static recurrenceKey(c, t, period = t.recurrence) {
    return JSON.stringify([c.normalizeConcept(t.concept), t.category, c.accountId(t), period]);
  }
  static renewalMark(id, date) {
    return JSON.stringify([id, date]);
  }
  static serviceContext(c) {
    const services = c.db.plus.services || [];
    const txs = services.length ? c.db.transactions.filter((t) => t.type === 'expense') : [];
    const byId = new Map(txs.map((t) => [t.id, t])),
      groups = new Map(),
      booked = new Set(),
      marks = new Set();
    for (const t of txs) {
      const mark = c.db.plus.subCharges218?.[t.id];
      if (mark) marks.add(mark);
      else
        booked.add(JSON.stringify([t.date, t.category, c.normalizeConcept(t.concept), c.accountId(t)]));
      if (!c.isRecurringTx(t)) continue;
      const key = this.recurrenceKey(c, t);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(t);
    }
    const managed = new Set(),
      ends = new Map(),
      continuing = new Set();
    const rows = services.map((s) => {
      const source = byId.get(s.source);
      const key = source && this.recurrenceKey(c, source, s.period);
      // Las archivadas antes de la 2.18 conservan su semántica hasta que se fija una baja.
      if (key && (s.active || s.cancelFrom)) managed.add(key);
      if (key && s.cancelFrom)
        ends.set(key, !ends.has(key) || s.cancelFrom > ends.get(key) ? s.cancelFrom : ends.get(key));
      else if (key && s.active) continuing.add(key);
      return { s, source, key };
    });
    for (const key of continuing) ends.delete(key);
    return { rows, groups, booked, marks, managed, ends };
  }
  static blocksForecast(c, policy, t, date) {
    if (t.type !== 'expense' || !policy.ends.size) return false;
    const end = policy.ends.get(this.recurrenceKey(c, t));
    return !!end && date >= end;
  }
  static renovations(c, day, policy = this.serviceContext(c), through = null) {
    const out = [];
    for (const { s, source, key } of policy.rows) {
      if (!s.active && !s.cancelFrom) continue;
      const list = (policy.groups.get(key) || [])
        .filter((t) => t.date <= day && c.done(t, day))
        .sort((a, b) => a.date.localeCompare(b.date));
      const step = s.period === 'annual' ? 12 : 1;
      const prior = source && list.filter((t) => t.date < s.start).at(-1);
      const anchor =
        prior && this.move(prior.date, step) === s.start && prior.date.slice(-2) > s.start.slice(-2)
          ? prior.date
          : s.start;
      let seen = 0,
        rate = s.value;
      const category =
        source?.category ||
        c.db.categories.find((x) => x.id === 'cat_suscripciones' && !x.off215)?.id ||
        c.db.categories.find((x) => x.type === 'expense' && !x.off215)?.id ||
        '';
      const account = source ? c.accountId(source) : 'main';
      const names = [
        ...new Set([s.name, source?.concept].filter(Boolean).map((name) => c.normalizeConcept(name))),
      ];
      // A linked service begins with the already recorded payment, not a second payment that day.
      for (let i = 0; ; i++) {
        const date = this.move(anchor, i * step);
        if (
          (through && date > through) ||
          !this.serviceDate(date) ||
          (s.cancelFrom && date >= s.cancelFrom)
        )
          break;
        if (s.source && date <= s.start) continue;
        while (seen < list.length && list[seen].date <= date) rate = cents(list[seen++].amount);
        if (
          policy.marks.has(this.renewalMark(s.id, date)) ||
          names.some((name) => policy.booked.has(JSON.stringify([date, category, name, account])))
        )
          continue;
        out.push({
          id: 'renewal218_' + s.id + '_' + date,
          renewal218: s.id,
          type: 'expense',
          concept: s.name,
          category,
          account218: account,
          date,
          amount: rate / 100,
          recurrence: 'none',
          preview216: 'Renovación prevista',
          state218: date > day ? 'Programado' : date === day ? 'Pendiente' : 'Vencido',
        });
        if (!through && date > day) break;
      }
    }
    return out;
  }
  static days(a, b) {
    return (Date.parse(b) - Date.parse(a)) / 86400000;
  }
  static offset(d, n) {
    return new Date(Date.parse(d) + 86400000 * n).toISOString().slice(0, 10);
  }
  static move(d, n) {
    const k = shift(d.slice(0, 7), n);
    return (
      k +
      '-' +
      String(
        Math.min(+d.slice(-2), new Date(Date.parse(shift(k, 1) + '-01') - 86400000).getUTCDate()),
      ).padStart(2, '0')
    );
  }
  static index(start, day, period) {
    if (day <= start || period === 'project') return 0;
    if (period === 'week') return Math.floor(this.days(start, day) / 7);
    const months = (+day.slice(0, 4) - +start.slice(0, 4)) * 12 + +day.slice(5, 7) - +start.slice(5, 7);
    const step = { month: 1, quarter: 3, year: 12 }[period];
    const i = Math.floor(months / step);
    return i - (this.move(start, i * step) > day ? 1 : 0);
  }
  static budget(c, p) {
    const { day, entries } = c.ledgerEngine.index();
    const i = this.index(p.start, day, p.period);
    const boundary = (j) =>
      p.period === 'week'
        ? this.offset(p.start, j * 7)
        : this.move(p.start, j * { month: 1, quarter: 3, year: 12, project: 0 }[p.period]);
    const start = boundary(i),
      end = p.period === 'project' ? p.end : this.offset(boundary(i + 1), -1);
    const totals = new Map();
    for (const t of entries) {
      if (
        t.type !== 'expense' ||
        t.date < p.start ||
        t.date > end ||
        (p.category && t.category !== p.category)
      )
        continue;
      if (
        p.tag &&
        !String(c.p.tags[t.id] || '')
          .toLowerCase()
          .split(/[,;]+/)
          .map((x) => x.trim())
          .includes(p.tag.toLowerCase())
      )
        continue;
      const j = t.date >= start ? i : this.index(p.start, t.date, p.period);
      totals.set(j, (totals.get(j) || 0) + cents(t.amount));
    }
    let carry = 0;
    if (p.roll) for (let j = 0; j < i; j++) carry = Math.max(0, carry + p.value - (totals.get(j) || 0));
    const spent = totals.get(i) || 0,
      limit = p.value + carry,
      left = limit - spent;
    const days = this.days(start, end) + 1,
      elapsed = Math.min(days, Math.max(0, this.days(start, day) + 1));
    const daily = elapsed < days ? Math.floor(Math.max(0, left) / (days - elapsed)) : null;
    return {
      start,
      end,
      spent,
      carry,
      limit,
      left,
      daily,
      elapsed,
      days,
      fast: spent * days > limit * elapsed,
    };
  }
  static candidates(c) {
    const groups = new Map();
    for (const t of c.ledgerEngine.index().entries) {
      if (t.type !== 'expense' || t.loanId || !c.isRecurringTx(t)) continue;
      const key = this.recurrenceKey(c, t);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(t);
    }
    return [...groups.values()].map((list) => list.sort((a, b) => a.date.localeCompare(b.date)));
  }
  static subscription(s, day, list) {
    const last = list?.at(-1),
      value = last ? cents(last.amount) : s.value;
    const previous = list?.length > 1 ? cents(list.at(-2).amount) : s.previous;
    const annual = (last?.recurrence || s.period) === 'annual',
      step = annual ? 12 : 1;
    let start = last?.date || s.start;
    // Conserva el día de cobro original si febrero u otro mes corto lo recortó.
    const prior = list?.at(-2);
    if (prior && this.move(prior.date, step) === start && prior.date.slice(-2) > start.slice(-2))
      start = prior.date;
    let i = this.index(start, day, annual ? 'year' : 'month');
    let next = this.move(start, i * step);
    if (next < day || (last && next <= last.date)) next = this.move(start, (i + 1) * step);
    return {
      next,
      value,
      annual: annual ? value : value * 12,
      diff: previous ? value - previous : 0,
      days: this.days(day, next),
    };
  }
}
