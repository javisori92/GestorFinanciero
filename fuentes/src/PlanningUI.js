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
    const a = this.a,
      groups = Planning.candidates(a),
      all = a.p.services;
    const items = all
      .map((s, i) => ({
        s,
        i,
        ...Planning.subscription(
          s,
          today(),
          groups.find((g) => g.some((t) => t.id === s.source)),
        ),
      }))
      .sort((x, y) => x.next.localeCompare(y.next));
    const active = items.filter((x) => x.s.active),
      cost = sum(active, (x) => x.annual);
    const cards = items
      .map(
        ({ s, i, next, value, annual, diff, days }) =>
          '<article class="health27"><small>' +
          (!s.active
            ? 'Archivada'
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
          (s.active ? '<small>Próxima renovación · ' + dateLabel(next) + '</small>' : '') +
          (diff
            ? '<span class="' +
              (diff > 0 ? 'minus' : 'pos') +
              '">' +
              (diff > 0 ? 'Subida de ' : 'Bajada de ') +
              amt(Math.abs(diff)) +
              ' por cobro</span>'
            : '') +
          note(amt(Money.divide(annual, 12, 0)) + ' al mes · ' + amt(annual) + ' al año') +
          (s.active
            ? '<label><input type="checkbox" class="save28" onchange="app.planning.savings()" value="' +
              annual +
              '"> Simular baja</label>'
            : '') +
          '<div class="actions28">' +
          btn('Editar', 'planning.edit(false,' + i + ')') +
          btn(s.active ? 'Archivar' : 'Reactivar', 'planning.toggle(' + i + ')') +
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
            'Las renovaciones son estimaciones. Archivar o simular una baja solo afecta a esta vista. No cancela contratos ni cambia movimientos o previsiones.',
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
  toggle(i) {
    const s = this.a.p.services[i];
    s.active = !s.active;
    this.a.commit();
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
          : note('Seguimiento manual. No genera movimientos.'));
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
        if (confirm('¿Eliminar este seguimiento? Se conservarán los movimientos.')) {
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
        start,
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
              source: t?.id || '',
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
