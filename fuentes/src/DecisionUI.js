class DecisionUI {
  constructor(a) {
    this.a = a;
    this.k = null;
    this.metric = 'expense';
    this.fields = [
      ['price', 'Precio (€)', 9500, 7500],
      ['down', 'Entrada (€)', 2500, 2500],
      ['rate', 'TIN anual (%)', 6, 6],
      ['term', 'Plazo (meses)', 36, 36],
      ['fees', 'Gastos iniciales (€)', 0, 0],
      ['insurance', 'Seguro anual (€)', 300, 300],
      ['maintenance', 'Mantenimiento anual (€)', 250, 350],
      ['fuel', 'Combustible o energía al mes (€)', 60, 60],
      ['other', 'Otros costes anuales (€)', 0, 0],
      ['resale', 'Reventa al final (€)', 5000, 3500],
    ];
  }
  fromBuy() {
    const form = $('purchase');
    if (!form.reportValidity()) return;
    const values = Object.fromEntries(new FormData(form));
    this.seed = {
      price: values.price,
      down: values.down,
      rate: values.rate,
      term: values.term,
      insurance: 0,
      maintenance: 0,
      fuel: 0,
      other: values.cost,
      resale: 0,
    };
    this.a.switchTab('compare');
  }
  compare() {
    const controls = [0, 1]
      .map(
        (i) =>
          '<div class="option29">' +
          field(
            'name' + i,
            'Alternativa ' + (i ? 'B' : 'A'),
            this.form?.['name' + i] || 'Opción ' + (i ? 'B' : 'A'),
          ) +
          this.fields
            .map(([k, label, a, b]) => {
              const v = !i && this.seed ? (this.seed[k] ?? a) : (this.form?.[k + i] ?? (i ? b : a));
              return this.input(k + i, label, v);
            })
            .join('') +
          '</div>',
      )
      .join('');
    this.seed = null;
    return box(
      'Coste total de dos alternativas',
      note(
        'Ejemplos editables. Para pagar al contado, iguala entrada y precio. Para comparar con no comprar, deja todos los importes de una opción a cero.',
      ) +
        '<form id="compare29" oninput="document.getElementById(&quot;result29&quot;).replaceChildren()" onsubmit="event.preventDefault();app.decide.calculate()">' +
        this.input('months', 'Periodo de uso común (meses)', this.form?.months || 48) +
        '<div class="pair29">' +
        controls +
        '</div><button class="act primary">Calcular y comparar</button></form><div id="result29" aria-live="polite"></div>',
      go('Simular compra', 'buy'),
    );
  }
  input(k, l, v) {
    const int = k.startsWith('term') || k === 'months';
    return (
      '<label>' +
      l +
      '<input required type="number" name="' +
      k +
      '" min="' +
      (int ? 1 : 0) +
      '" max="' +
      (int ? 600 : k.startsWith('rate') ? 100 : 1000000000) +
      '" step="' +
      (int ? 1 : 0.01) +
      '" value="' +
      esc(v) +
      '"></label>'
    );
  }
  calculate() {
    const f = (this.form = Object.fromEntries(new FormData($('compare29')))),
      n = +f.months;
    let results;
    try {
      results = [0, 1].map((i) =>
        Decision.cost(
          Object.fromEntries(
            this.fields.map(([k]) => [k, ['rate', 'term'].includes(k) ? +f[k + i] : cents(f[k + i])]),
          ),
          n,
        ),
      );
    } catch (e) {
      $('result29').textContent = e.message;
      return;
    }
    const diff = results[0].total - results[1].total;
    const p = this.a.plan(),
      history = this.a.months(6, false).filter((x) => x.used),
      margin = history.length ? PeriodReport.summarize(history).balance : null;
    const names = [0, 1].map((i) => esc(f['name' + i].trim() || 'Opción ' + (i ? 'B' : 'A')));
    $('result29').innerHTML =
      '<div class="saving28">' +
      (diff
        ? names[diff > 0 ? 1 : 0] + ' cuesta ' + amt(Math.abs(diff)) + ' menos en ' + n + ' meses.'
        : 'Ambas alternativas tienen el mismo coste neto.') +
      '</div>' +
      '<div class="compare212" role="table" aria-label="Comparativa de compras"><div role="row" class="heads212"><span role="columnheader">Concepto</span>' +
      names
        .map((name, i) => '<strong role="columnheader">' + (i ? 'B' : 'A') + ' · ' + name + '</strong>')
        .join('') +
      '</div>' +
      [
        ['Coste neto', (r) => amt(r.total)],
        ['Coste mensual equivalente', (r) => amt(r.monthly)],
        ['Desembolso inicial', (r) => amt(r.initial)],
        ['Saldo libre tras la entrada y gastos', (r) => money(p.cash - p.reserved - r.initial)],
        ['Cuota ordinaria', (r) => amt(r.regular)],
        ['Balance mensual tras la compra¹', (r) => (margin === null ? '—' : money(margin - r.burden))],
        ['Intereses hasta la venta', (r) => amt(r.interest)],
        ['Uso y mantenimiento', (r) => amt(r.running)],
        ['Pérdida de valor', (r) => amt(r.depreciation)],
        ['Deuda al vender', (r) => amt(r.debt)],
      ]
        .map(
          ([label, render]) =>
            '<div role="row"><span role="rowheader">' +
            label +
            '</span>' +
            results.map((r) => '<b role="cell">' + render(r) + '</b>').join('') +
            '</div>',
        )
        .join('') +
      '</div>' +
      note(
        'Coste neto = precio menos reventa, más gastos iniciales, intereses y uso. Se liquida la deuda al vender sin penalización. El capital pendiente ya está incluido en el precio.',
      ) +
      note(
        '¹ Balance medio de los meses válidos de los seis últimos meses completos, menos cuota ordinaria y costes de uso prorrateados. Sin historial se muestra un guion. Simulación temporal a tipo fijo, sin modificar la bóveda.',
      );
    $('result29').scrollIntoView({ block: 'start' });
  }
  change(k, m) {
    if (k && k <= month() && k >= '1902-01') this.k = k;
    if (m) this.metric = m;
    this.a.renderAll();
  }
  detail(i) {
    const { label, tx } = this.details[i];
    this.a.work.dialog(
      label,
      tx.length
        ? tx
            .map((t) =>
              row(
                esc(t.concept) + '<small>' + dateLabel(t.date) + '</small>',
                money((t.type === 'income' ? 1 : -1) * cents(t.amount)),
              ),
            )
            .join('')
        : empty('Sin movimientos confirmados.'),
    );
  }
  report() {
    if (!this.k || this.k > month()) this.k = month();
    const data = (this.data = Decision.report(this.a, this.k)),
      { rows, current, previous, days, flows } = data;
    const details = (this.details = []),
      link = (label, tx, body, cls = '', style = '') =>
        '<button type="button" class="hit29 ' +
        cls +
        '" style="' +
        style +
        '" aria-label="' +
        esc(label) +
        '" title="' +
        esc(label) +
        '" onclick="app.decide.detail(' +
        (details.push({ label, tx }) - 1) +
        ')">' +
        body +
        '</button>';
    const m = this.metric,
      peak = Math.max(1, ...rows.flat().map((r) => Math.abs(r[m]))),
      max = Math.max(1, ...days.map((d) => d.amount));
    const title = keyLabel(this.k);
    const toolbar =
      '<div class="tools29"><label>Mes de cierre<input type="month" min="1902-01" max="' +
      month() +
      '" value="' +
      this.k +
      '" onchange="app.decide.change(this.value)"></label>' +
      btn('Descargar PDF', 'decide.pdf()', 'primary') +
      '</div>';
    const summary = group(
      ...[
        ['income', 'Ingresos'],
        ['expense', 'Gastos'],
        ['net', 'Balance'],
      ].map(([key, l]) =>
        metric(
          l,
          current.known ? amt(current[key]) : '—',
          current.known && previous.known
            ? 'Cambio interanual · ' +
                (current[key] > previous[key] ? '+' : '') +
                amt(current[key] - previous[key])
            : 'Sin comparación',
        ),
      ),
    );
    const bars = rows
      .map(
        (pair) =>
          '<div class="barrow29"><small>' +
          keyLabel(pair[0].key) +
          '</small><div>' +
          pair
            .map((r, i) => {
              const text = r.known ? amt(r[m]) : '—';
              return link(
                keyLabel(r.key) + ' · ' + text,
                r.tx,
                '<i style="width:' + (Math.abs(r[m]) * 100) / peak + '%"></i><span>' + text + '</span>',
                'bar29 ' + (i ? 'past29 ' : '') + (r[m] < 0 ? 'neg29' : ''),
              );
            })
            .join('') +
          '</div></div>',
      )
      .join('');
    const cal =
      '<div class="calendar29">' +
      ['L', 'M', 'X', 'J', 'V', 'S', 'D'].map((d) => '<small>' + d + '</small>').join('') +
      days
        .map((d, i) =>
          d.date > today()
            ? '<span></span>'
            : link(
                dateLabel(d.date) + ' · ' + amt(d.amount),
                d.tx,
                i + 1 + '<small>' + (d.amount ? amt(d.amount) : '·') + '</small>',
                'day29',
                (i ? '' : 'grid-column:' + (((new Date(d.date).getUTCDay() + 6) % 7) + 1) + ';') +
                  '--heat:' +
                  Math.sqrt(d.amount / max) * 0.45,
              ),
        )
        .join('') +
      '</div>';
    const flow = ['income', 'expense']
      .map(
        (type) =>
          '<div><h3>' +
          (type === 'income' ? 'Ingresos' : 'Gastos') +
          ' · ' +
          amt(current[type]) +
          '</h3>' +
          (flows
            .filter((x) => x.type === type)
            .map((x) =>
              link(
                x.name + ' · ' + amt(x.amount),
                x.tx,
                '<span>' +
                  esc(x.name) +
                  '</span><b>' +
                  amt(x.amount) +
                  '</b><i style="width:' +
                  (x.amount * 100) / (current[type] || 1) +
                  '%"></i>',
                'flow29 ' + type,
              ),
            )
            .join('') || empty('Sin movimientos')) +
          '</div>',
      )
      .join('');
    return (
      toolbar +
      note('El PDF contiene importes y categorías sin cifrar. Guárdalo en una ubicación privada.') +
      summary +
      box(
        'Comparación interanual',
        note(
          'Primera barra de cada mes · periodo seleccionado. Segunda · año anterior. El mes en curso se compara hasta el mismo día. El rojo indica balance negativo. Pulsa una barra para ver los movimientos.',
        ) + bars,
        '<select aria-label="Magnitud" id="metric29" onchange="app.decide.change(null,this.value)">' +
          [
            ['expense', 'Gastos'],
            ['income', 'Ingresos'],
            ['net', 'Balance'],
          ]
            .map(([k, l]) => opt(k, l, m))
            .join('') +
          '</select>',
      ) +
      box(
        'Mapa de gastos · ' + title,
        note('Mayor intensidad indica más gasto. Pulsa un día para consultar sus movimientos.') + cal,
      ) +
      box(
        'Flujo de dinero · ' + title,
        '<div class="pair29">' +
          flow +
          '</div>' +
          row('Balance', money(current.net)) +
          note(
            'Movimientos confirmados, sin transferencias internas. Cada barra indica la proporción dentro de los ingresos o gastos. Pulsa una categoría para ver el detalle.',
          ),
      )
    );
  }
  pdf() {
    if (!this.a.work.hidden) ReportPDF.save(this.data);
  }
}
