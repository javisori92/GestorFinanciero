// Señales reproducibles. Todos los importes internos están en céntimos.
class Insights {
  static median(values) {
    const sorted = [...values].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 ? sorted[mid] : Money.centsMean(sorted[mid - 1] + sorted[mid], 2);
  }

  static liquidity(plan, day) {
    // Agrupar por día evita depender del orden de registro. Vencidos a fecha de hoy.
    const daily = new Map();
    for (const t of plan.a) {
      const date = t.date < day ? day : t.date;
      daily.set(date, (daily.get(date) || 0) + signed(t));
    }
    let balance = plan.cash;
    const steps = [];
    for (const date of [...daily.keys()].sort()) {
      balance += daily.get(date);
      steps.push({ date, balance });
    }
    return { steps, first: steps.find(s => s.balance < 0), closing: plan.closing };
  }

  static analyze(c, month) {
    const { day, byMonth } = c.ledgerEngine.index();
    const now = day.slice(0, 7);
    const limit = month === now ? Number(day.slice(8)) : 31;
    const history = [];
    const categories = new Map(c.db.categories.map(cat => [cat.id, cat.name]));
    const totals = new Map(), groups = new Map(), rises = [];
    for (let i = 0; i <= 6; i++) {
      const key = shift(month, -i);
      const review = c.p.review[key];
      const rows = byMonth.get(key) || [];
      if (key > now || review === 'skip' || (!rows.length && review !== 'yes')) continue;
      if (i) history.push(key);
      for (const t of rows) {
        if (t.type !== 'expense' || t.loanId || c.forecastEngine.fixedExpense(t)) continue;
        const value = cents(t.amount);
        if (value <= 0) continue;
        if (Number(t.date.slice(8)) <= limit) {
          if (!totals.has(t.category)) totals.set(t.category, new Map());
          const map = totals.get(t.category);
          map.set(key, (map.get(key) || 0) + value);
        }
        // El simulador usa exclusivamente meses completos anteriores.
        if (!i) continue;
        const name = c.normalizeConcept(t.concept);
        if (!name) continue;
        const id = JSON.stringify([t.category, name]);
        if (!groups.has(id)) groups.set(id, { name: t.concept, category: t.category, months: new Set(), values: [] });
        const group = groups.get(id);
        group.months.add(key);
        group.values.push(value);
      }
    }
    for (const [id, map] of totals) {
      const current = map.get(month) || 0;
      if (!current) continue;
      const sample = history.map(key => ({ key, value: map.get(key) || 0 }));
      if (sample.filter(s => s.value > 0).length < 3) continue;
      const typical = Insights.median(sample.map(s => s.value));
      const delta = current - typical;
      if (typical > 0 && delta >= 2000 && delta * 10 >= typical * 3)
        rises.push({ name: categories.get(id) || 'Sin categoría', current, typical, delta, sample });
    }
    const options = [];
    for (const g of groups.values()) {
      if (g.months.size < 3 || g.values.length < history.length * 2) continue;
      options.push({ name: g.name, category: categories.get(g.category) || 'Sin categoría',
        count: g.values.length, months: g.months.size, typical: Insights.median(g.values) });
    }
    return { history, limit, now, excluded: c.p.review[month] === 'skip',
      rises: rises.sort((a,b) => b.delta - a.delta).slice(0,3),
      options: options.sort((a,b) => b.count - a.count).slice(0,3),
      risk: month === now ? Insights.liquidity(c.plan(), day) : null };
  }
}
