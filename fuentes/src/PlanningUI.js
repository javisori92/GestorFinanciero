class PlanningUI {
  constructor(a) {
    this.a = a;
    this.periods = {
      week: 'Semanal',
      month: 'Mensual',
      quarter: 'Trimestral',
      year: 'Anual',
      project: 'Proyecto con fecha final',
    };
  }
  plans() {
    const a = this.a;
    const cards = a.p.plans
      .map((p, i) => {
        const b = Planning.budget(a, p);
        const category = p.category
          ? a.db.categories.find((c) => c.id === p.category)?.name || 'Categoría eliminada'
          : 'Todos los gastos';
        const status = !b.elapsed
          ? 'Próximamente'
          : b.left < 0
            ? 'Límite superado'
            : today() > b.end
              ? 'Finalizado'
              : b.fast
                ? 'Por encima del ritmo'
                : 'Dentro del ritmo';
        return (
          '<article class="health27"><small>' +
          esc(category) +
          (p.tag ? ' · #' + esc(p.tag) : '') +
          '</small><b>' +
          esc(p.name) +
          '</b><small>' +
          dateLabel(b.start) +
          ' – ' +
          dateLabel(b.end) +
          '</small><progress max="' +
          b.limit +
          '" value="' +
          Math.min(b.spent, b.limit) +
          '" aria-label="Gasto sobre límite"></progress><span>' +
          amt(b.spent) +
          ' de ' +
          amt(b.limit) +
          '</span>' +
          money(b.left) +
          '<small>Disponible · ' +
          status +
          '</small>' +
          (p.roll ? note('Acumulado incluido · ' + amt(b.carry)) : '') +
          (b.daily !== null && b.elapsed ? note(amt(b.daily) + ' al día desde mañana') : '') +
          btn('Editar', 'planning.edit(true,' + i + ')') +
          '</article>'
        );
      })
      .join('');
    return box(
      'Planes de gasto',
      note(
        'Cada plan cuenta gastos confirmados. Puedes combinar categoría y etiqueta. Un mismo gasto puede aparecer en varios planes.',
      ) +
        (cards
          ? '<div class="healthGrid27">' + cards + '</div>'
          : empty('Crea un plan semanal, mensual, trimestral, anual o para un proyecto.')) +
        note(
          'El ritmo compara el porcentaje gastado con los días transcurridos. La acumulación suma los sobrantes positivos desde la fecha inicial, incluso en periodos sin movimientos.',
        ),
      btn('Nuevo plan', 'planning.edit(true)', 'primary'),
    );
  }
  subs() {
    const a = this.a, day = today(), groups = Planning.candidates(a), all = a.p.services;
    const projected = new Map(), pending = new Map();
    for (const r of Planning.renovations(a, day)) {
      if (r.date >= day && !projected.has(r.renewal218)) projected.set(r.renewal218, r.date);
      if (r.date <= day) pending.set(r.renewal218, (pending.get(r.renewal218) || 0) + 1);
    }
    const items = all
      .map((s, i) => {
        const calc = Planning.subscription(s, day, groups.find((g) => g.some((t) => t.id === s.source)));
        const next = projected.get(s.id) || '';
        return { ...calc, s, i, next, days: next ? Planning.days(day, next) : Infinity,
          running: s.active && (!s.cancelFrom || day < s.cancelFrom) };
      })
      .sort((x, y) => (x.next || '9999').localeCompare(y.next || '9999'));
    const active = items.filter((x) => x.running), cost = sum(active, (x) => x.annual);
    const cards = items
      .map(
        ({ s, i, next, value, annual, diff, days, running }) =>
          '<article class="health27"><small>' +
          (s.cancelFrom
            ? running ? 'Baja programada' : 'Dada de baja'
            : !s.active ? 'Archivada'
            : days === 0
              ? 'Renovación hoy'
              : days <= 7
                ? 'Renovación en ' + days + ' días'
                : 'Activa') +
          '</small><b>' +
          esc(s.name) +
          '</b><span>' +
          amt(value) +
          ((groups.find((g) => g.some((t) => t.id === s.source))?.at(-1)?.recurrence || s.period) ===
          'annual'
            ? ' al año'
            : ' al mes') +
          '</span>' +
          (s.source && !groups.some((g) => g.some((t) => t.id === s.source))
            ? note('Falta el cobro vinculado. Revisa el precio y la fecha.')
            : '') +
          (next ? '<small>Próxima renovación · ' + dateLabel(next) + '</small>' : '') +
          (s.cancelFrom ? note('Sin nuevos cargos desde el ' + dateLabel(s.cancelFrom)) : '') +
          (pending.has(s.id) ? note('En Movimientos → Pendientes: ' + pending.get(s.id)) : '') +
          (diff
            ? '<span class="' +
              (diff > 0 ? 'minus' : 'pos') +
              '">' +
              (diff > 0 ? 'Subida de ' : 'Bajada de ') +
              amt(Math.abs(diff)) +
              ' por cobro</span>'
            : '') +
          note(amt(Money.divide(annual, 12, 0)) + ' al mes · ' + amt(annual) + ' al año') +
          (running
            ? '<label><input type="checkbox" class="save28" onchange="app.planning.savings()" value="' +
              annual +
              '"> Simular baja</label>'
            : '') +
          '<div class="actions28">' +
          btn('Editar', 'planning.edit(false,' + i + ')') +
          (s.cancelFrom
            ? btn('Cambiar fecha de baja', 'planning.cancel(' + i + ')') + btn('Quitar baja', 'planning.reactivate(' + i + ')')
            : btn('Dar de baja', 'planning.cancel(' + i + ')') +
              (!s.active ? btn('Reactivar', 'planning.reactivate(' + i + ')') : '')) +
          '</div></article>',
      )
      .join('');
    const suggestions = groups
      .map((g, i) => {
        const t = g.at(-1);
        return all.some((s) => g.some((x) => x.id === s.source))
          ? ''
          : row(
              esc(t.concept) +
                '<small>' +
                amt(cents(t.amount)) +
                (t.recurrence === 'annual' ? ' al año' : ' al mes') +
                ' · ' +
                dateLabel(t.date) +
                '</small>',
              btn('Seguir', 'planning.edit(false,-1,' + i + ')'),
            );
      })
      .join('');
    return (
      group(
        metric('Coste mensual', amt(Money.divide(cost, 12, 0)), active.length + ' activas'),
        metric('Coste anual', amt(cost), 'A precios actuales'),
        metric('Renovaciones en 7 días', active.filter((x) => x.days <= 7).length, 'Incluye hoy'),
      ) +
      box(
        'Mis suscripciones',
        '<div id="savings28" class="saving28" role="status">Marca «Simular baja» para calcular el ahorro anual.</div>' +
          (cards
            ? '<div class="healthGrid27">' + cards + '</div>'
            : empty('Añade un servicio o elige uno de los gastos recurrentes.')) +
          note(
            'Los cargos vencidos quedan en Movimientos → Pendientes hasta registrarlos. Dar de baja detiene las previsiones desde la fecha elegida y conserva los movimientos ya guardados. La baja no cancela el servicio con el proveedor.',
          ),
        btn('Añadir servicio', 'planning.edit(false)', 'primary'),
      ) +
      box(
        'Gastos recurrentes',
        note(
          'Elige cuáles son suscripciones. Se actualizan con los cobros confirmados del mismo concepto, cuenta, categoría y frecuencia.',
        ) + (suggestions || empty('Sin más gastos recurrentes.')),
      )
    );
  }
  savings() {
    const total = [...document.querySelectorAll('.save28:checked')].reduce(
      (v, e) => v + Number(e.value),
      0,
    );
    $('savings28').textContent =
      'Ahorro potencial · ' + amt(total) + ' al año · ' + amt(Money.divide(total, 12, 0)) + ' al mes';
  }
  cancel(i) {
    const a = this.a, s = a.p.services[i];
    if (!s) return;
    const d = a.work.dialog('Dar de baja · ' + s.name,
      '<form id="cancel218">' +
      field('date', 'Primer día sin cargo', s.cancelFrom || today(), 'date', 'required min="1900-01-01" max="9900-12-31"') +
      note('Se mantienen los cobros anteriores y todos los movimientos guardados. Esto no cancela la suscripción con el proveedor.') +
      '<div class="actions28"><button class="act primary">Guardar baja</button>' +
      '<button class="act" type="button" id="keep218">Volver</button></div></form>');
    $('keep218').onclick = () => d.close();
    const f = $('cancel218');
    f.onsubmit = (e) => {
      e.preventDefault();
      const date = f.elements.date.value;
      if (!Planning.serviceDate(date)) return;
      s.cancelFrom = date;
      d.close();
      a.commit();
    };
  }
  reactivate(i) {
    const a = this.a, s = a.p.services[i];
    if (!s || (s.cancelFrom && !confirm('¿Quitar la baja? Volverán a mostrarse las renovaciones no registradas.'))) return;
    delete s.cancelFrom;
    s.active = true;
    a.commit();
  }
  edit(plan, i = -1, j = -1) {
    const a = this.a,
      list = plan ? a.p.plans : a.p.services,
      old = list[i],
      groups = plan ? [] : Planning.candidates(a);
    const g = groups[j] || groups.find((l) => l.some((t) => t.id === old?.source)),
      t = g?.at(-1);
    const p = old || {
      name: t?.concept || '',
      period: t?.recurrence || (plan ? 'month' : 'monthly'),
      start: t?.date || today(),
      end: today(),
      value: t ? cents(t.amount) : 0,
    };
    const periods = plan ? this.periods : { monthly: 'Mensual', annual: 'Anual' };
    const body =
      field('name', 'Nombre', p.name) +
      select(
        'period',
        'Periodo',
        Object.entries(periods)
          .map(([v, n]) => opt(v, n, p.period))
          .join(''),
      ) +
      field(
        'value',
        plan ? 'Límite por periodo (€)' : 'Precio por cobro (€)',
        t ? t.amount : p.value / 100,
        'number',
        'min="0.01"',
      ) +
      field(
        'start',
        plan ? 'Primer día' : t ? 'Último cobro' : 'Primera renovación',
        t?.date || p.start,
        'date',
        'min="1900-01-01" max="9900-12-31"',
      ) +
      (plan
        ? field('end', 'Último día', p.end, 'date') +
          select(
            'category',
            'Categoría',
            opt('', 'Todos los gastos', p.category) +
              a.db.categories
                .filter((c) => c.type === 'expense' && (!c.off215 || p.category === c.id))
                .map((c) => opt(c.id, c.name, p.category))
                .join(''),
          ) +
          '<label>Etiqueta opcional<input name="tag" maxlength="90" value="' +
          esc(p.tag || '') +
          '"></label>' +
          select(
            'roll',
            'Saldo sobrante',
            opt('no', 'Reiniciar cada periodo') + opt('yes', 'Acumular', p.roll ? 'yes' : 'no'),
          )
        : t
          ? note('El precio y la fecha se actualizan desde Movimientos.')
          : note('La renovación queda pendiente hasta que registres el cobro.'));
    const d = a.work.dialog(
      plan ? 'Plan de gasto' : 'Suscripción',
      '<form id="form28">' +
        body +
        '<div class="actions28"><button class="act primary">Guardar</button>' +
        (old ? '<button id="delete28" type="button" class="act">Eliminar</button>' : '') +
        '</div></form>',
    );
    const f = $('form28'),
      e = f.elements;
    if (plan) {
      e.period.onchange = () => {
        const project = e.period.value === 'project';
        e.end.parentElement.hidden = !project;
        e.end.disabled = !project;
        e.roll.parentElement.hidden = project;
        e.end.min = e.start.value;
      };
      e.start.onchange = e.period.onchange;
      e.period.onchange();
    } else if (t) {
      e.period.value = t.recurrence;
      for (const k of ['period', 'value', 'start']) e[k].disabled = true;
    }
    if (old)
      $('delete28').onclick = () => {
        if (confirm(safeId(old.source) && old.cancelFrom
          ? '¿Eliminar este seguimiento? Se conservan los movimientos, pero puede volver la previsión del gasto recurrente vinculado.'
          : '¿Eliminar este seguimiento? Se conservarán los movimientos.')) {
          list.splice(i, 1);
          d.close();
          a.commit();
        }
      };
    f.onsubmit = (event) => {
      event.preventDefault();
      const period = e.period.value,
        value = cents(e.value.value),
        start = e.start.value;
      const x = {
        name: e.namedItem('name').value.trim(),
        id: old?.id || uid(),
        value,
        start: !plan && t && old ? old.start : start,
        period,
        ...(plan
          ? {
              end: period === 'project' ? e.end.value : start,
              roll: period !== 'project' && e.roll.value === 'yes',
              category: e.category.value,
              tag: e.tag.value.trim(),
            }
          : {
              active: old?.active ?? true,
              source: old?.source || t?.id || '',
              ...(old?.cancelFrom ? { cancelFrom: old.cancelFrom } : {}),
              previous: t
                ? 0
                : old && old.period === period
                  ? old.value !== value
                    ? old.value
                    : old.previous
                  : 0,
            }),
      };
      if (!Planning.check(x, plan)) {
        alert('Revisa el nombre, las fechas y el importe. El máximo es de 1.000 millones de euros.');
        return;
      }
      if (old) list[i] = x;
      else list.push(x);
      d.close();
      a.commit();
    };
  }
}
