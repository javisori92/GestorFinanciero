class OutlookUI {
  constructor(a) {
    this.a = a;
    this.params = { n: 12, spread: 15, shock: 0, shockAt: 1, extraIncome: 0 };
    this.case = 'mid';
    this.window = 6;
    this.graph = 'saving';
    this.names = { high: 'Optimista', mid: 'Base', low: 'Pesimista' };
  }
  num(v, unit = '%') {
    return v == null ? '—' : v.toLocaleString('es-ES', { maximumFractionDigits: 1 }) + ' ' + unit;
  }
  choose(key, value) {
    if (key === 'n') {
      this.params.n = value;
      this.params.shockAt = Math.min(value, this.params.shockAt);
    } else this[key] = value;
    this.a.renderAll();
  }
  periods(health = false) {
    const n = health ? this.window : this.params.n;
    return (
      '<div class="range27">' +
      (health ? [3, 6, 12] : [3, 6, 12, 24])
        .map(
          (i) =>
            '<button type="button" aria-label="' +
            i +
            ' meses" aria-pressed="' +
            (i === n) +
            '" onclick="app.outlook.choose(\'' +
            (health ? 'window' : 'n') +
            "'," +
            i +
            ')">' +
            i +
            ' m</button>',
        )
        .join('') +
      '</div>'
    );
  }
  toolbar(health) {
    return (
      '<div class="top27"><div><strong>' +
      (health ? 'Últimos meses completos' : 'Próximos meses completos') +
      '</strong><small>' +
      (health
        ? 'Se omiten los meses excluidos o sin revisar cuando faltan datos.'
        : 'Desde el cierre estimado de ' + keyLabel(month()) + '.') +
      '</small></div>' +
      this.periods(health) +
      btn(health ? 'Mis objetivos' : 'Simular', health ? 'outlook.edit(true)' : 'outlook.edit(false)') +
      '</div>'
    );
  }
  edit(health) {
    const c = health ? this.model.targets : this.params;
    const fields = health
      ? [
          ['saving', 'Ahorro mínimo (%)', 0, 100],
          ['fixed', 'Máximo de gastos fijos (%)', 0, 100],
          ['debt', 'Máximo de cuotas (%)', 0, 100],
          ['fund', 'Reserva objetivo (meses)', 1, 36],
          ['alert', 'Avisar si el gasto sube al menos (%)', 1, 500],
          ['minimum', 'Diferencia mínima para avisar (€)', 0, 10000000, true],
        ]
      : [
          ['spread', 'Variación de gasto variable (± %)', 0, 100],
          ['shock', 'Imprevisto en el escenario pesimista (€)', 0, 10000000, true],
          ['shockAt', 'Mes del imprevisto (1 = próximo mes)', 1, c.n],
          ['extraIncome', 'Ingreso adicional mensual en los tres escenarios (€)', 0, 10000000, true],
        ];
    const d = this.a.work.dialog(
      health ? 'Objetivos personales' : 'Simular escenarios',
      '<p>' +
        (health
          ? 'Son referencias editables, no recomendaciones. Se guardarán en la bóveda.'
          : 'Los cambios solo afectan a esta simulación durante la sesión. Evita añadir ingresos recurrentes ya registrados.') +
        '</p><form id="form27">' +
        fields
          .map(
            ([id, text, min, max, eur]) =>
              '<label>' +
              text +
              '<input required type="number" step="' +
              (eur ? '0.01' : '1') +
              '" name="' +
              id +
              '" min="' +
              min +
              '" max="' +
              max +
              '" value="' +
              (eur ? c[id] / 100 : c[id]) +
              '"></label>',
          )
          .join('') +
        '<div class="split"><button type="button" id="reset27">Restablecer</button><button class="act primary">' +
        (health ? 'Guardar' : 'Aplicar') +
        '</button></div></form>',
    );
    const form = $('form27');
    $('reset27').onclick = () => {
      const v = health ? Outlook.options() : { spread: 15, shock: 0, shockAt: 1, extraIncome: 0 };
      for (const [id, , , , eur] of fields) form.elements[id].value = eur ? v[id] / 100 : v[id];
    };
    form.onsubmit = (e) => {
      e.preventDefault();
      const values = Object.fromEntries(
        fields.map(([id, , , , eur]) => [
          id,
          eur ? cents(form.elements[id].value) : form.elements[id].valueAsNumber,
        ]),
      );
      d.close();
      if (health) {
        this.a.p.targets = values;
        this.a.commit();
      } else {
        Object.assign(this.params, values);
        this.a.renderAll();
      }
    };
  }
  chart(title) {
    return (
      '<div class="gf-trend chart27"><div class="trend-tools"><button class="expand" aria-label="Ampliar gráfico" onclick="Trends.zoom(this.closest(\'.chart27\'),\'' +
      title +
      "','projection27')\">" +
      icon('expand') +
      '</button></div><div class="graph-frame"><canvas role="img" aria-label="' +
      title +
      '" id="plot27"></canvas></div></div>'
    );
  }
  forecast() {
    const m = (this.model = new Outlook(this.a)),
      p = this.params;
    let f;
    try {
      f = this.data = m.project(p);
    } catch (e) {
      return this.toolbar(false) + box('Previsión no disponible', esc(e.message));
    }
    const { rows, base } = f,
      last = rows.at(-1),
      id = this.case,
      end = last[id],
      label = this.names[id];
    const first = rows.find((r) => r[id].free < 0);
    const cards = Object.entries(this.names)
      .map(
        ([k, name]) =>
          '<button class="case27 ' +
          k +
          '" data-case="' +
          k +
          '" aria-pressed="' +
          (id === k) +
          "\" onclick=\"app.outlook.choose('case','" +
          k +
          '\')"><span>' +
          name +
          '</span><b>' +
          amt(last[k].balance) +
          '</b><small>' +
          {
            high: '−' + p.spread + ' % de gasto variable',
            mid: 'Sin ajustes de gasto',
            low: '+' + p.spread + ' % de gasto variable' + (p.shock ? ' e imprevisto' : ''),
          }[k] +
          '</small></button>',
      )
      .join('');
    const assumptions = [
      'Cierre de partida ' + amt(base.closing),
      'Gasto variable medio ' +
        (f.count ? amt(f.normal) + ' al mes (' + f.count + ' de 6 meses)' : 'sin historial'),
    ].join(' · ');
    const notices = [];
    if (!f.count)
      notices.push('Sin meses válidos. Solo se proyectan compromisos e importes introducidos.');
    if (!f.hasIncome)
      notices.push(
        'Sin ingresos futuros previstos. Marca los ingresos habituales como recurrentes o usa Simular.',
      );
    if (p.extraIncome) notices.push('Simulación con ' + amt(p.extraIncome) + ' adicionales al mes.');
    if (p.shock)
      notices.push(
        'Imprevisto de ' +
          amt(p.shock) +
          ' en ' +
          keyLabel(rows[p.shockAt - 1].k) +
          ' en el escenario pesimista.',
      );
    if (base.closing < base.reserved)
      notices.push('El cierre de este mes no cubre las reservas actuales.');
    if (first)
      notices.push(
        'En ' + keyLabel(first.k) + ' el saldo libre previsto es ' + amt(first[id].free) + '.',
      );
    const events = this.events(m, rows);
    return (
      this.toolbar(false) +
      box(
        'Saldo previsto en ' + keyLabel(last.k),
        '<div class="cases27">' +
          cards +
          '</div>' +
          this.chart('Evolución del saldo') +
          note(assumptions) +
          note(
            'La línea continua muestra cierres reconstruidos y el saldo de hoy. Las discontinuas parten del cierre estimado. Selecciona un escenario para ver su detalle.',
          ) +
          notices.map((x) => '<div class="notice27">' + x + '</div>').join(''),
      ) +
      group(
        metric('Saldo final · ' + label, amt(end.balance), keyLabel(last.k)),
        metric('Reserva prevista', amt(last.reserve), 'Objetivos de ahorro'),
        metric('Saldo libre', money(end.free), 'Después de las reservas'),
      ) +
      box(
        'Desglose mensual · ' + label,
        '<div class="sc"><table class="table27"><thead><tr><th>Mes</th><th>Ingresos</th><th>Recurrentes</th><th>Financiación</th><th>Otros registrados</th><th>Variable estimado</th><th>Imprevisto</th><th>Balance</th><th>Saldo</th><th>Libre</th></tr></thead><tbody>' +
          rows
            .map(
              (r) =>
                '<tr><td>' +
                keyLabel(r.k) +
                '</td>' +
                [r.income, r.fixed, r.loans, r.booked, r[id].estimate, r[id].unexpected]
                  .map((v) => '<td>' + amt(v) + '</td>')
                  .join('') +
                '<td>' +
                money(r[id].net) +
                '</td><td>' +
                amt(r[id].balance) +
                '</td><td>' +
                money(r[id].free) +
                '</td></tr>',
            )
            .join('') +
          '</tbody></table></div>',
      ) +
      box(
        'Pagos anuales y fin de préstamos',
        events || note('Sin vencimientos de este tipo en el periodo.'),
        go('Calendario', 'calendar'),
      ) +
      box(
        'Cómo se estima el saldo',
        note(
          'Se prolongan las series mensuales y anuales activas. Un registro recurrente del mismo mes, tipo, cuenta, categoría y concepto sustituye a la estimación y actualiza las siguientes. Los pagos puntuales se suman aparte. Las cuotas siguen su calendario.',
        ) +
          note(
            'Cada mes se descuenta del gasto variable medio lo ya programado como gasto puntual, sin bajar de cero. Solo se ajusta lo que queda por estimar. Los ingresos puntuales pasados no se repiten.',
          ) +
          note(
            'Saldo libre = saldo menos reservas actuales y aportaciones mensuales previstas hasta cada meta. Son simulaciones de cierre de mes. No reflejan descubiertos dentro del mes ni modifican tus cuentas.',
          ),
      )
    );
  }
  events(m, rows) {
    const list = [];
    for (const r of rows)
      for (const t of r.annual) list.push([r.k, esc(t.concept) + ' · Anual', amt(cents(t.amount))]);
    for (const { loan, stats } of m.ending(rows.length))
      list.push([
        stats.lastDate.slice(0, 7),
        esc(loan.name) + ' · Última cuota prevista',
        amt(cents(stats.remaining.at(-1).amount)),
      ]);
    return list
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([k, t, v]) => row(t + '<small>' + keyLabel(k) + '</small>', v))
      .join('');
  }
  health() {
    const m = (this.model = new Outlook(this.a)),
      h = m.health(this.window),
      t = m.targets;
    const card = (title, val, goal, info, min = true) => {
      const status =
        val == null
          ? 'Sin base de cálculo'
          : (min ? val >= goal : val <= goal)
            ? 'Dentro del objetivo'
            : 'Fuera del objetivo';
      return (
        '<div class="health27"><small>' +
        title +
        '</small><b>' +
        this.num(val) +
        '</b><span>' +
        status +
        ' · ' +
        (min ? '≥ ' : '≤ ') +
        goal +
        ' %</span><p>' +
        info +
        '</p></div>'
      );
    };
    const growth = h.growth == null ? (h.change == null ? '—' : money(h.change)) : this.num(h.growth);
    const items = m.anomalies();
    const alerts =
      items.count < 3
        ? note('Se necesitan al menos tres meses válidos de los últimos seis para comparar categorías.')
        : items.items
            .map((x) =>
              row(
                esc(x.name) + '<small>' + amt(x.spent) + ' frente a ' + amt(x.avg) + ' de media</small>',
                money(x.diff).replace('pos', 'minus') +
                  '<small>' +
                  (x.rate === null ? 'Sin gasto previo' : this.num(x.rate)) +
                  '</small>',
              ),
            )
            .join('') || note('Ninguna categoría supera los dos umbrales.');
    return (
      this.toolbar(true) +
      box(
        'Salud financiera',
        '<div class="healthGrid27">' +
          card('Tasa de ahorro', h.saving, t.saving, 'Ingresos menos gastos, dividido entre ingresos.') +
          card(
            'Gastos fijos',
            h.fixed,
            t.fixed,
            'Gastos recurrentes sobre ingresos, sin cuotas.',
            false,
          ) +
          card(
            'Cuotas sobre ingresos',
            h.debt,
            t.debt,
            'Cuotas confirmadas sobre ingresos del periodo.',
            false,
          ) +
          '<div class="health27"><small>Autonomía</small><b>' +
          this.num(h.runway, 'meses') +
          '</b><p>Saldo libre actual de ' +
          amt(h.liquid) +
          ' dividido entre el gasto medio mensual' +
          (h.avg ? ' de ' + amt(h.avg) : '') +
          '.</p></div>' +
          '<div class="health27"><small>Cobertura de emergencia</small><b>' +
          this.num(h.fund) +
          '</b><progress max="100" value="' +
          Math.min(100, h.fund || 0) +
          '"></progress><p>Objetivo de ' +
          t.fund +
          ' meses' +
          (h.target ? ' · ' + amt(h.target) : '') +
          '. Se usa el efectivo libre, sin contar reservas.</p></div>' +
          '<div class="health27"><small>Patrimonio · cambio anual</small><b>' +
          growth +
          '</b><p>' +
          (h.past
            ? keyLabel(h.past[0]) + ' a ' + keyLabel(h.latest[0]) + ' · ' + amt(h.change)
            : 'Requiere dos valoraciones separadas por 12 meses.') +
          '</p>' +
          go('Patrimonio', 'wealth') +
          '</div></div>' +
          note(
            h.count +
              ' de ' +
              this.window +
              ' meses válidos · Los objetivos son editables. Los porcentajes se calculan sobre totales del periodo. Sin ingresos o gastos suficientes se muestra un guion.',
          ),
        go('Revisar meses', 'averages'),
      ) +
      box(
        'Evolución mensual',
        this.chart('Evolución de indicadores') +
          note(
            this.graph === 'runway'
              ? 'Saldo reconstruido al cierre, sin descontar reservas históricas, dividido entre el gasto medio de los meses válidos de cada periodo móvil de ' +
                  this.window +
                  ' meses.'
              : this.graph === 'wealth'
                ? 'Solo se muestran las valoraciones registradas.'
                : 'Cada punto usa los movimientos confirmados de ese mes. Los huecos indican que faltan datos válidos. La línea discontinua marca tu objetivo.',
          ),
        '<select aria-label="Indicador" id="indicator27" onchange="app.outlook.choose(\'graph\',this.value)">' +
          [
            ['saving', 'Ahorro'],
            ['fixed', 'Gastos fijos'],
            ['debt', 'Cuotas'],
            ['runway', 'Autonomía bruta'],
            ['wealth', 'Patrimonio'],
          ]
            .map(([v, n]) => opt(v, n, this.graph))
            .join('') +
          '</select>',
      ) +
      box(
        'Gastos que se desvían de tu media',
        note(
          'Del día 1 al ' +
            items.today +
            ' de ' +
            keyLabel(m.now) +
            ' frente a los mismos días de ' +
            items.count +
            ' meses anteriores válidos. Se avisa desde un aumento del ' +
            t.alert +
            ' % y ' +
            amt(t.minimum) +
            ' o si aparece gasto nuevo por ese importe. Se excluyen préstamos.',
        ) + alerts,
        go('Por categoría', 'category-expenses'),
      )
    );
  }
  mount() {
    if (!$('plot27')) return;
    const m = this.model,
      theme = this.a.getChartTheme(),
      colors = Trends.palette(),
      series = [];
    const add = (label, data, color, dash = false, width = 2) =>
      series.push({
        label,
        data,
        borderColor: color,
        backgroundColor: color,
        borderDash: dash ? [6, 4] : [],
        pointRadius: width >= 2 ? 2.5 : 1.5,
        borderWidth: width,
        fill: false,
        spanGaps: false,
      });
    let labels,
      percent = false,
      months = false;
    if (this.a.activeTab === 'forecast') {
      const f = this.data,
        rows = f.rows,
        actual = f.past.map((r) => r.value / 100);
      labels = [
        ...f.past.slice(0, -1).map((r) => keyLabel(r.k)),
        'Hoy',
        'Cierre ' + keyLabel(m.now),
        ...rows.map((r) => keyLabel(r.k)),
      ];
      add('Saldo real', [...actual, ...Array(rows.length + 1).fill(null)], theme.text);
      add(
        'Cierre estimado',
        [...Array(actual.length - 1).fill(null), actual.at(-1), f.base.closing / 100],
        theme.muted,
        true,
      );
      for (const [id, color] of [
        ['mid', colors[2]],
        ['high', colors[0]],
        ['low', colors[1]],
      ])
        add(
          this.names[id],
          [
            ...Array(actual.length).fill(null),
            f.base.closing / 100,
            ...rows.map((r) => r[id].balance / 100),
          ],
          color,
          true,
          id === this.case ? 3 : 1.5,
        );
    } else {
      const data = m.history.slice(-this.window),
        g = this.graph;
      labels = data.map((r) => keyLabel(r.k));
      months = g === 'runway';
      percent = g !== 'wealth' && !months;
      if (months) {
        add('Autonomía bruta', m.autonomy(this.window), colors[2]);
        add(
          'Objetivo',
          data.map(() => m.targets.fund),
          theme.muted,
          true,
        );
      } else if (percent) {
        add(
          $('indicator27').selectedOptions[0].textContent,
          data.map((r) =>
            r.used
              ? Outlook.ratio(g === 'saving' ? r.i - r.e : g === 'fixed' ? r.fixed : r.loans, r.i)
              : null,
          ),
          colors[2],
        );
        add(
          'Objetivo',
          data.map(() => m.targets[g]),
          theme.muted,
          true,
        );
      } else
        add(
          'Patrimonio',
          data.map((r) =>
            Number.isSafeInteger(this.a.p.history[r.k]) ? this.a.p.history[r.k] / 100 : null,
          ),
          colors[3],
        );
    }
    this.a.charts.projection27 = new Chart($('plot27'), {
      type: 'line',
      data: { labels, datasets: series },
      options: {
        animation: false,
        maintainAspectRatio: false,
        responsive: true,
        interaction: { mode: 'index', intersect: false },
        plugins: {
          legend: {
            position: 'bottom',
            labels: { color: theme.text, usePointStyle: true, boxWidth: 8, font: { size: 11 } },
          },
          tooltip: {
            callbacks: {
              label: (c) =>
                c.dataset.label +
                ' · ' +
                (months
                  ? this.num(c.parsed.y, 'meses')
                  : percent
                    ? this.num(c.parsed.y)
                    : this.a.formatCurrency(c.parsed.y)),
            },
          },
        },
        scales: {
          x: {
            ticks: { maxRotation: 0, autoSkip: true, maxTicksLimit: 9, color: theme.muted },
            grid: { display: false },
          },
          y: {
            ticks: {
              maxTicksLimit: 7,
              color: theme.muted,
              callback: (v) =>
                v.toLocaleString('es-ES', { notation: 'compact' }) +
                (months ? ' meses' : percent ? ' %' : ' €'),
            },
            grid: { color: theme.grid },
          },
        },
      },
    });
  }
}
