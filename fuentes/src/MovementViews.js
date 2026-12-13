class MovementViews {
  static states = [['Confirmado', 'Conciliado'], ['Pendiente', 'Vencido'], ['Programado']];
  constructor(work) {
    this.work = work;
    this.a = work.a;
    this.mode = 0;
    const bar = document.createElement('div');
    bar.id = 'views216';
    bar.setAttribute('role', 'group');
    bar.setAttribute('aria-label', 'Movimientos por estado');
    this.buttons = ['Realizados', 'Pendientes', 'Programados'].map((name, i) => {
      const b = document.createElement('button');
      b.textContent = name;
      b.onclick = () => this.switch(i);
      bar.append(b);
      return b;
    });
    document.querySelector('.tx-tools').before(bar);
    this.day = today();
    const refresh = () => {
      if (!document.hidden && this.a.isVaultUnlocked() && this.day !== today()) {
        this.day = today();
        this.a.renderAll();
      }
    };
    this.a.listen(document, 'visibilitychange', refresh);
    const timer = setInterval(refresh, 30000);
    this.a.events.signal.addEventListener('abort', () => clearInterval(timer), { once: true });
  }
  switch(mode, draw = true) {
    this.mode = mode;
    this.work.order = 0;
    this.work.dir = mode === 2 && !$('tx-group').checked ? 1 : -1;
    $('state25').value = '';
    $('tx-filter-period').value = mode === 0 ? 'current' : 'all';
    this.a.txPage = 0;
    if (draw) this.work.draw();
  }
  rows() {
    const a = this.a,
      m = this.mode,
      day = today(),
      state = $('state25');
    this.buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(m === i)));
    const old = state.value;
    state.replaceChildren(
      new Option('Todos los estados', ''),
      ...MovementViews.states[m].map((s) => new Option(s, s, false, s === old)),
    );
    const rows = a
      .getAllTransactions()
      .filter((t) =>
        m === 0 ? a.done(t, day) : m === 1 ? t.date <= day && !a.done(t, day) : t.date > day,
      );
    if (m === 0) return rows;
    const belongs = (d) => (m === 1 ? d <= day : d > day);
    for (const t of a.planned())
      if (t.estimate && belongs(t.date)) rows.push({ ...t, preview216: 'Previsión recurrente' });
    if (a.p.services.some((s) => s.active)) {
      const groups = Planning.candidates(a);
      for (const s of a.p.services) {
        if (!s.active) continue;
        const list = groups.find((g) => g.some((t) => t.id === s.source));
        const { next, value } = Planning.subscription(s, day, list);
        if (!belongs(next)) continue;
        const source = list?.at(-1);
        if (
          [...rows, ...a.db.transactions].some(
            (t) =>
              t.type === 'expense' &&
              t.date === next &&
              (t.id === s.source ||
                [s.name, source?.concept].some(
                  (n) => n && a.normalizeConcept(n) === a.normalizeConcept(t.concept),
                )),
          )
        )
          continue;
        rows.push({
          id: source?.id || s.id,
          type: 'expense',
          concept: s.name,
          category:
            source?.category ||
            a.db.categories.find((c) => c.id === 'cat_suscripciones' && !c.off215)?.id ||
            '',
          date: next,
          amount: value / 100,
          recurrence: 'none',
          preview216: 'Renovación prevista',
        });
      }
    }
    return rows;
  }
  action(tr, t) {
    const cell = tr.cells[5];
    if (t.preview216) {
      cell.replaceChildren();
      const b = document.createElement('button');
      b.className = 'act216';
      b.textContent = 'Registrar';
      b.onclick = () => this.a.openTransactionModal(null, { ...t, notes: '' });
      cell.append(b);
      return true;
    }
    if (t.loanId && t.installment > 0 && !this.a.done(t)) {
      const b = document.createElement('button');
      b.className = 'act216';
      b.textContent = t.date > today() ? 'Anticipar' : 'Confirmar';
      b.onclick = () => this.a.mark(t.loanId, t.installment);
      cell.prepend(b);
    }
    return !!t.loanId;
  }
}
