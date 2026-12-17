// Las reglas clásicas siguen siendo dos líneas. Una regla avanzada ocupa una sola
// línea para que una versión anterior no la interprete como una coincidencia simple.
class Automation {
  static read(id, value) {
    if (typeof value !== 'string') return null;
    let rule;
    if (value.startsWith('v222:')) {
      try {
        rule = JSON.parse(value.slice(5));
      } catch {
        return null;
      }
    } else {
      const [target, text] = value.split('\n');
      rule = { target, text, mode: 'contains', account: '', min: 0, max: 0, paused: false };
    }
    if (!rule || !safeId(rule.target) || typeof rule.text !== 'string' || !rule.text.trim() ||
        !['contains', 'starts', 'exact'].includes(rule.mode) || typeof rule.paused !== 'boolean' ||
        !(rule.account === '' || safeId(rule.account)) ||
        ![rule.min, rule.max].every(n => Number.isSafeInteger(n) && n >= 0) ||
        (rule.max && rule.max < rule.min)) return null;
    return { ...rule, id, key: Ledger.conceptKey(rule.text) };
  }

  static compile(c) {
    const cats = new Map(c.db.categories.filter(cat => !cat.off215).map(cat => [cat.id, cat]));
    const priority = { exact: 3, starts: 2, contains: 1 };
    const rank = r => priority[r.mode] * 8 + (r.account ? 4 : 0) + !!r.min + !!r.max;
    return Object.entries(c.p.rules)
      .map(([id, value]) => this.read(id, value))
      .filter(r => r && !r.paused && cats.has(r.target))
      .map(r => ({ ...r, type: cats.get(r.target).type }))
      .sort((a,b) => b.key.length - a.key.length || rank(b) - rank(a));
  }

  static match(rules, t, account) {
    const key = Ledger.conceptKey(t.concept || '');
    const amount = cents(t.amount);
    return rules.find(r => {
      if (r.type !== t.type || (r.account && r.account !== account)) return false;
      if ((r.min || r.max) && (!(amount > 0) || amount < r.min || (r.max && amount > r.max))) return false;
      return r.mode === 'exact' ? key === r.key :
        r.mode === 'starts' ? key.startsWith(r.key) : key.includes(r.key);
    });
  }

  static changes(c) {
    const rules = this.compile(c), changes = [];
    for (const t of c.db.transactions) {
      if (t.loanId || c.p.checked[t.id] || c.p.subCharges218[t.id] || c.isRecurringTx(t)) continue;
      const rule = this.match(rules, t, c.accountId(t));
      if (rule && rule.target !== t.category)
        changes.push({ id: t.id, date: t.date, concept: t.concept, amount: t.amount,
          before: t.category, after: rule.target, pattern: rule.text, account: c.accountId(t) });
    }
    return changes.sort((a,b) => b.date.localeCompare(a.date));
  }

  static schedule(c, input) {
    const { concept, amount, target, account, start, frequency, count } = input;
    const cat = c.db.categories.find(x => x.id === target && !x.off215);
    const day = c.localDateInputValue();
    if (!cat || !c.p.accounts.some(a => a.id === account) || !Ledger.validConcept(concept) ||
        !Number.isSafeInteger(amount) || amount <= 0 || !isValidISODate(start) || start < day ||
        !['once','week','month','year'].includes(frequency) || !Number.isInteger(count) ||
        count < 1 || count > 36 || (frequency === 'once' && count !== 1))
      throw Error('Revisa el concepto, la cuenta, la categoría, el importe y las fechas.');
    const dates = Array.from({length:count}, (_,i) => frequency === 'week'
      ? Planning.offset(start, i * 7) : Planning.move(start, i * (frequency === 'year' ? 12 : 1)));
    if (!dates.every(isValidISODate)) throw Error('Revisa el año de la última operación.');
    const key = c.normalizeConcept(concept);
    const occupied = new Set();
    const inspect = t => {
      if (t.type === cat.type && c.accountId(t) === account && c.normalizeConcept(t.concept) === key)
        occupied.add(t.date);
    };
    c.getAllTransactions().forEach(inspect);
    c.planned().forEach(inspect);
    const policy = Planning.serviceContext(c);
    Planning.renovations(c, day, policy, dates.at(-1)).forEach(inspect);
    // Las series pueden abarcar más fechas que los 95 días de la agenda.
    for (const {tx} of c.getRecurringSeries(new Date(day + 'T12:00'), {includeLoans:false})) {
      if (tx.type !== cat.type || c.accountId(tx) !== account || c.normalizeConcept(tx.concept) !== key ||
          (tx.type === 'expense' && policy.managed.has(Planning.recurrenceKey(c, tx)))) continue;
      for (const date of dates) {
        const months = (Number(date.slice(0,4)) - Number(tx.date.slice(0,4))) * 12 +
          Number(date.slice(5,7)) - Number(tx.date.slice(5,7));
        if (months > 0 && (tx.recurrence === 'monthly' || months % 12 === 0) &&
            Planning.move(tx.date, months) === date) occupied.add(date);
      }
    }
    return dates.map(date => ({ date, concept, amount: amount / 100, type: cat.type,
      category: target, recurrence: 'none', notes: '', duplicate: occupied.has(date) }));
  }
}
