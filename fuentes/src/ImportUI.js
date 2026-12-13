class ImportUI {
  constructor(a) {
    this.a = a;
    this.dialog = document.createElement('dialog');
    this.dialog.className = 'bank26';
    this.dialog.setAttribute('aria-label', 'Importar extracto');
    document.body.append(this.dialog);
    this.dialog.innerHTML =
      '<header><div><small>MI CUENTA · IMPORTACIÓN LOCAL</small><h2>Importar extracto</h2></div><button aria-label="Cerrar" id="ibClose">' +
      icon('xmark') +
      '</button></header><div id="ibBody"></div><p role="alert" id="ibError"></p><footer id="ibActions"></footer>';
    this.body = $('ibBody');
    const cleanup = () => {
      this.dialog.remove();
      this.book = null;
      this.data = null;
      this.rows = null;
      this.aliases = this.edits = this.remembered = null;
      a.events.signal.removeEventListener('abort', cleanup);
    };
    a.events.signal.addEventListener('abort', cleanup, { once: true });
    $('ibClose').onclick = () => this.dialog.close();
    this.dialog.onclose = cleanup;
    this.pick();
    this.dialog.showModal();
  }
  live() {
    return this.dialog.isConnected && this.dialog.open && this.a === app && this.a.isVaultUnlocked();
  }
  warn(text = '') {
    $('ibError').textContent = text;
  }
  actions(back, forward, fn, next) {
    this.warn();
    $('ibActions').innerHTML =
      '<button id="ibBack">' +
      back +
      '</button><button class="main26" id="ibNext">' +
      forward +
      '</button>';
    $('ibBack').onclick = fn;
    $('ibNext').onclick = next;
    this.dialog.scrollTop = 0;
  }
  pick() {
    this.book = null;
    this.data = null;
    this.rows = null;
    this.aliases = this.edits = this.remembered = null;
    this.body.innerHTML =
      '<div class="drop26">' +
      icon('file-import') +
      '<h3>Elige un extracto bancario</h3><p>CSV, TSV o Excel .xlsx · Hasta 8 MB y 10.000 movimientos</p><input type="file" id="ibFile" accept=".csv,.tsv,.txt,.xlsx" aria-label="Extracto bancario"></div><p>Se leerá en este dispositivo. Podrás revisar las filas antes de añadirlas. Elige un extracto de una sola cuenta en euros.</p>';
    this.actions(
      'Cancelar',
      'Elegir archivo',
      () => this.dialog.close(),
      () => $('ibFile').click(),
    );
    $('ibFile').onchange = (e) => this.open(e.target.files[0]);
    const zone = this.body.firstElementChild;
    zone.ondragover = (e) => e.preventDefault();
    zone.ondrop = (e) => {
      e.preventDefault();
      this.open(e.dataTransfer.files[0]);
    };
  }
  async open(file) {
    if (!file || this.busy) return;
    this.busy = true;
    this.warn('Leyendo extracto…');
    try {
      const book = await Statement.open(file);
      if (!this.live()) return;
      this.book = book;
      this.file = file.name;
      this.settings = null;
      this.setup();
    } catch (e) {
      if (this.live()) this.warn(e.message);
    } finally {
      this.busy = false;
    }
  }
  setup() {
    const b = this.book;
    const options = b.sheets
      ? b.sheets.map((s, i) => opt(i, s.name)).join('')
      : [
          [';', 'Punto y coma'],
          [',', 'Coma'],
          ['\t', 'Tabulador'],
          ['|', 'Barra vertical'],
        ]
          .map(([v, n]) => opt(v, n, b.sep))
          .join('');
    this.body.innerHTML =
      '<p class="progress26">1 de 2 · Preparar <strong>' +
      esc(this.file) +
      '</strong></p><div class="grid26"><label>Cuenta de destino<select id="ibAccount">' +
      this.a.accountsSelect($('tx-by-account').value || 'main') +
      '</select></label><label>' +
      (b.sheets ? 'Hoja' : 'Separador') +
      '<select id="ibSource">' +
      options +
      '</select></label><label>Empezar en la fila<select id="ibLine"></select></label><label class="tick26"><input type="checkbox" id="ibHeader"> Esa fila contiene títulos</label></div><div id="ibMap"></div>';
    this.actions(
      'Otro archivo',
      'Revisar movimientos',
      () => this.pick(),
      () => this.review(),
    );
    $('ibSource').onchange = () => this.load();
    $('ibLine').onchange = $('ibHeader').onchange = () => this.mapping();
    if (this.settings) {
      for (const [k, v] of Object.entries(this.settings)) if ($(k) && k !== 'ibLine') $(k).value = v;
      this.lines();
      $('ibLine').value = this.settings.ibLine;
      $('ibHeader').checked = this.header;
      this.mapping(this.settings);
    } else this.load();
  }
  async load() {
    const seq = (this.seq = (this.seq || 0) + 1);
    const source = $('ibSource');
    $('ibMap').replaceChildren();
    $('ibLine').replaceChildren();
    $('ibNext').disabled = true;
    this.warn();
    try {
      const rows = await this.book.rows(source.value);
      if (!this.live() || !source.isConnected || this.seq !== seq) return;
      if (!rows.length) throw Error('Esta hoja está vacía. Elige otra.');
      this.data = rows;
      const { at, header } = Statement.header(rows);
      this.lines();
      $('ibLine').value = at;
      $('ibHeader').checked = header;
      this.mapping();
    } catch (e) {
      if (this.live() && source.isConnected && seq === this.seq) this.warn(e.message);
    }
  }
  lines() {
    $('ibLine').innerHTML = this.data
      .slice(0, 61)
      .map((r, i) => opt(i, r.line + ' · ' + r.cells.join(' ').slice(0, 34)))
      .join('');
  }
  mapping(settings) {
    if (!$('ibLine').value) return;
    this.warn();
    const i = +$('ibLine').value,
      head = $('ibHeader').checked,
      rows = this.data.slice(i + Number(head)),
      labels = this.data[i].cells;
    const width = Math.max(labels.length, ...rows.map((r) => r.cells.length));
    const names = Array.from(
      { length: width },
      (_, j) => j + 1 + ' · ' + String((head ? labels[j] : rows[0]?.cells[j]) ?? '').slice(0, 45),
    );
    const m = head ? Statement.match(labels) : {};
    const split = m.amount < 0 && (m.debit >= 0 || m.credit >= 0);
    const fields = {
      date: 'Fecha',
      concept: 'Concepto',
      amount: 'Importe',
      debit: 'Cargos',
      credit: 'Abonos',
      type: 'Tipo de movimiento',
      category: 'Categoría',
      notes: 'Notas',
      currency: 'Divisa',
    };
    $('ibMap').innerHTML =
      '<h3>Columnas y formato</h3><div class="grid26"><label>Importes<select id="ibMode"><option value="signed">Positivo = ingreso</option><option value="reverse">Positivo = gasto</option><option value="split">Cargos y abonos separados</option></select></label><label>Fecha<select id="ibOrder"><option value="dm">Día / mes / año</option><option value="md">Mes / día / año</option></select></label><label>Decimal en texto<select id="ibDecimal"><option value="auto">Automático</option><option value=",">Coma · 1.234,56</option><option value=".">Punto · 1,234.56</option></select></label>' +
      Object.entries(fields)
        .map(
          ([k, n]) =>
            '<label>' +
            n +
            '<select id="col-' +
            k +
            '"><option value="-1">Sin asignar</option>' +
            names.map((x, j) => opt(j, x, m[k])).join('') +
            '</select></label>',
        )
        .join('') +
      '</div><p id="ibGuide"></p><div class="scroll26"><table><thead><tr>' +
      names.map((n) => '<th>' + esc(n) + '</th>').join('') +
      '</tr></thead><tbody>' +
      rows
        .slice(0, 3)
        .map(
          (r) =>
            '<tr>' +
            names.map((n, j) => '<td>' + esc(String(r.cells[j] ?? '').slice(0, 90)) + '</td>').join('') +
            '</tr>',
        )
        .join('') +
      '</tbody></table></div>';
    $('ibMode').value = split ? 'split' : 'signed';
    if (settings) for (const [k, v] of Object.entries(settings)) if ($(k)) $(k).value = v;
    const mode = () => {
      const two = $('ibMode').value === 'split';
      for (const k of ['amount', 'type', 'credit', 'debit'])
        $('col-' + k).parentNode.hidden = ['amount', 'type'].includes(k) ? two : !two;
      $('ibGuide').textContent = two
        ? 'Asigna fecha, concepto y al menos una columna de cargos o abonos.'
        : 'Asigna fecha, concepto e importe. Si asignas el tipo, este determina el sentido. Las fechas ISO se reconocen automáticamente.';
    };
    $('ibMode').onchange = mode;
    mode();
    $('ibNext').disabled = !rows.length || rows.length > 10000 || width < 3;
    if ($('ibNext').disabled)
      this.warn(
        width < 3
          ? 'Se necesitan al menos tres columnas. Revisa el separador.'
          : 'Se necesitan entre 1 y 10.000 filas de datos.',
      );
  }
  review() {
    const map = {},
      mode = $('ibMode').value;
    this.settings = Object.fromEntries(
      [...this.body.querySelectorAll('select')].map((e) => [e.id, e.value]),
    );
    this.header = $('ibHeader').checked;
    for (const k of Object.keys(Statement.fields)) {
      const el = $('col-' + k);
      map[k] = el.parentNode.hidden ? -1 : +el.value;
    }
    const used = Object.values(map).filter((v) => v >= 0);
    if (
      map.date < 0 ||
      map.concept < 0 ||
      (mode === 'split' ? Math.max(map.debit, map.credit) < 0 : map.amount < 0)
    )
      return this.warn('Asigna fecha, concepto y las columnas de importes.');
    if (new Set(used).size !== used.length)
      return this.warn('Hay una columna asignada a dos campos distintos.');
    const a = this.a,
      account = (this.account = $('ibAccount').value);
    const config = {
      mode,
      order: $('ibOrder').value,
      decimal: $('ibDecimal').value,
      epoch: this.book.epoch,
    };
    this.revision = a.db.revision;
    this.aliases = new Map(a.p.importNames.map((rule) => [Ledger.conceptKey(rule.original), rule]));
    this.edits = new Map();
    this.remembered = new Map();
    this.useAliases = true;
    const installments = new Map();
    for (const loan of a.getLoanTransactions()) {
      if (!(loan.installment > 0) || a.accountId(loan) !== account) continue;
      const k = cents(loan.amount);
      if (!installments.has(k)) installments.set(k, new Map());
      const dates = installments.get(k);
      if (!dates.has(loan.date)) dates.set(loan.date, []);
      dates.get(loan.date).push(loan);
    }
    const known = new Set(
        a
          .getAllTransactions()
          .filter((t) => a.accountId(t) === account)
          .map((t) => this.duplicateKey(t, account)),
      ),
      seen = new Set();
    const cats = a.db.categories.filter((c) => !c.off215);
    const rules = Object.values(a.p.rules)
      .map((v) => v.split('\n'))
      .filter((r) => r[1])
      .sort((a, b) => b[1].length - a[1].length);
    const first = +$('ibLine').value,
      start = first + Number(this.header);
    if (
      this.header &&
      [map.amount, map.debit, map.credit].some(
        (i) => i >= 0 && /\b(USD|GBP|CHF|JPY|CAD|MXN|AUD)\b|[$£¥]/i.test(this.data[first].cells[i]),
      )
    )
      return this.warn(
        'La columna elegida parece estar expresada en otra divisa. Solo se admiten euros.',
      );
    const expected = this.data[first].cells.length;
    this.rows = this.data.slice(start).map((r, i) => {
      try {
        if (!this.book.sheets && r.cells.length !== expected) throw Error('Número de columnas distinto');
        const t = Statement.parse(r, map, config);
        const key = this.duplicateKey(t, account);
        const dates = t.type === 'expense' && installments.get(cents(t.amount));
        const candidates = dates
          ? [0, -1, 1, -2, 2, -3, 3].flatMap((n) => dates.get(Planning.offset(t.date, n)) || [])
          : [];
        const dup = known.has(key)
          ? 'Ya en cuenta'
          : seen.has(key)
            ? 'Repetido en archivo'
            : candidates.length
              ? 'Posible cuota · ' + candidates[0].concept
              : '';
        seen.add(key);
        const group = cats.filter((c) => c.type === t.type);
        const category = group.find((c) => Statement.norm(c.name) === t.sourceCategory);
        const rule = rules.find(
          ([id, word]) =>
            group.some((c) => c.id === id) && t.concept.toLowerCase().includes(word.toLowerCase()),
        );
        delete t.sourceCategory;
        t.sourceConcept = t.concept;
        const originalKey = Ledger.conceptKey(t.sourceConcept);
        const alias = this.aliases.get(originalKey);
        if (alias && alias.name !== t.concept) {
          this.remembered.set(originalKey, alias);
          t.concept = alias.name;
        }
        t.category =
          category?.id || rule?.[0] || group.find((c) => c.name === 'Sin clasificar')?.id || '';
        return {
          i,
          line: r.line,
          t,
          originalKey,
          dup,
          matches: t.date <= today() ? candidates.filter((c) => !a.p.checked[c.id]) : [],
          selected: !dup,
          origin: category ? 'Extracto' : rule ? 'Regla' : '',
        };
      } catch (e) {
        return { i, line: r.line, error: e.message, raw: r.cells.join(' · ').slice(0, 125) };
      }
    });
    this.show();
  }
  duplicateKey(t, account) {
    return this.a.work.key({ ...t, concept: Ledger.conceptKey(t.sourceConcept || t.concept) }, account);
  }
  editConcept(row, value) {
    const name = value.trim();
    if (!Ledger.validConcept(name)) {
      this.warn('Escribe un concepto de hasta 180 caracteres.');
      return;
    }
    const group = this.rows.filter((r) => r.originalKey === row.originalKey);
    const changed = group.filter((r) => r.t.concept !== name).length;
    if (!changed) return;
    this.edits.set(row.originalKey, {
      id: this.aliases.get(row.originalKey)?.id || uid(),
      original: row.t.sourceConcept,
      name,
    });
    for (const r of group) r.t.concept = name;
    this.notice('Concepto cambiado a «' + name + '» en ' + changed + ' filas de la vista previa.');
  }
  changeCategory(row, value) {
    if (value && !this.a.db.categories.some((c) => c.type === row.t.type && c.id === value)) return;
    let changed = 0;
    for (const r of this.rows) {
      if (r.originalKey !== row.originalKey || r.t.type !== row.t.type) continue;
      if (r.t.category !== value) changed++;
      r.t.category = value;
    }
    const name = this.a.db.categories.find((c) => c.id === value)?.name || 'Sin clasificar';
    this.notice(
      'Categoría «' + name + '» aplicada a ' + changed + ' filas con el mismo concepto y tipo.',
    );
  }
  notice(text) {
    this.warn();
    $('ibNotice').textContent = text;
  }
  renderRowEdits() {
    this.body.querySelectorAll('[data-concept]').forEach((input) => {
      const { t } = this.rows[input.dataset.concept];
      input.value = t.concept;
      input.closest('td').querySelector('.original26').textContent =
        t.concept === t.sourceConcept ? '' : 'Original: ' + t.sourceConcept;
    });
    this.body.querySelectorAll('[data-category]').forEach((select) => {
      const { t } = this.rows[select.dataset.category];
      select.value = [...select.options].some((option) => option.value === t.category) ? t.category : '';
    });
    this.totals();
  }
  historicalRenames(edits) {
    return new Map(
      this.a.db.transactions.flatMap((t) => {
        const key = Ledger.conceptKey(t.sourceConcept || t.concept);
        const edit = edits.get(key);
        const before = this.aliases.get(key)?.name;
        if (
          !edit ||
          edit.name === t.concept ||
          (Ledger.conceptKey(t.concept) !== key && t.concept !== before)
        )
          return [];
        return [[t.id, { ...t, sourceConcept: t.sourceConcept || t.concept, concept: edit.name }]];
      }),
    );
  }
  show() {
    const a = this.a,
      rows = this.rows;
    const count = (fn) => rows.filter(fn).length;
    this.body.innerHTML =
      '<p class="progress26">2 de 2 · Revisar <strong>' +
      esc(a.p.accounts.find((x) => x.id === this.account).name) +
      '</strong></p><div id="ibTotals"></div><div class="tools26"><select id="ibFilter" aria-label="Filtrar resultados">' +
      [
        ['all', 'Todas las filas · ' + rows.length],
        ['new', 'Nuevos · ' + count((r) => r.t && !r.dup)],
        ['dup', 'Posibles duplicados · ' + count((r) => r.dup)],
        ['error', 'Errores · ' + count((r) => r.error)],
        ['marked', 'Seleccionados'],
      ]
        .map(([v, n]) => opt(v, n))
        .join('') +
      '</select><button id="ibNew">Solo nuevos</button><button id="ibNone">Desmarcar todo</button></div><p>Para conciliar un cargo con una cuota, elige la cuota sin marcar la fila como movimiento nuevo. Se conserva el vencimiento si el cargo es posterior. Las coincidencias se buscan en la misma cuenta por importe y fecha (±3 días). Los demás duplicados se buscan por cuenta, fecha, concepto original, tipo e importe. Solo se añadirán si los marcas. Los cambios de concepto y categoría se aplican a las filas coincidentes en esta vista. Si renombras un concepto, al confirmar también se actualizarán los movimientos guardados con ese nombre. Los errores quedan excluidos.</p><div id="ibList" class="scroll26"></div><div class="tools26" id="ibPages"></div><p id="ibNote"></p><label class="tick26"><input type="checkbox" id="ibChecked"> Marcar como conciliados los movimientos hasta hoy</label>';
    const updateNotice = document.createElement('p');
    updateNotice.id = 'ibNotice';
    updateNotice.setAttribute('role', 'status');
    $('ibTotals').after(updateNotice);
    if (this.remembered.size) {
      const details = document.createElement('details');
      details.innerHTML =
        '<summary>Nombres recordados · ' +
        this.remembered.size +
        '</summary><label class="tick26"><input type="checkbox" id="ibUseNames" checked> Aplicar nombres recordados en esta importación</label><ul></ul>';
      const list = details.querySelector('ul');
      for (const rule of [...this.remembered.values()].slice(0, 20)) {
        const li = document.createElement('li');
        li.textContent = rule.original + ' → ' + rule.name;
        list.append(li);
      }
      if (this.remembered.size > 20) {
        const li = document.createElement('li');
        li.textContent =
          'Y ' +
          (this.remembered.size - 20) +
          ' más. Consulta el concepto original debajo de cada fila.';
        list.append(li);
      }
      $('ibTotals').after(details);
      $('ibUseNames').onchange = (e) => {
        this.useAliases = e.target.checked;
        for (const r of rows) {
          if (!r.t || this.edits.has(r.originalKey)) continue;
          r.t.concept = (this.useAliases && this.aliases.get(r.originalKey)?.name) || r.t.sourceConcept;
        }
        this.renderRowEdits();
        this.notice(
          this.useAliases
            ? 'Nombres recordados aplicados en la vista previa.'
            : 'Nombres originales recuperados en la vista previa. Se mantienen tus cambios manuales.',
        );
      };
    }
    this.actions(
      'Volver',
      'Continuar',
      () => this.setup(),
      () => this.commit(),
    );
    $('ibFilter').onchange = () => this.list(0);
    $('ibNew').onclick = () => {
      for (const r of rows) {
        r.link = null;
        r.selected = !!r.t && !r.dup;
      }
      this.list(0);
    };
    $('ibNone').onclick = () => {
      for (const r of rows) {
        r.link = null;
        r.selected = false;
      }
      this.list(0);
    };
    this.list(0);
  }
  list(page) {
    const filter = $('ibFilter').value;
    const rows = this.rows.filter(
      (r) =>
        ({ all: true, new: r.t && !r.dup, dup: r.dup, error: r.error, marked: r.selected || r.link })[
          filter
        ],
    );
    const pages = Math.max(1, Math.ceil(rows.length / 40));
    page = Math.max(0, Math.min(pages - 1, page));
    const options = (t) =>
      '<option value="">Sin clasificar</option>' +
      this.a.db.categories
        .filter((c) => !c.off215 && c.type === t.type && c.name !== 'Sin clasificar')
        .map((c) => opt(c.id, c.name, t.category))
        .join('');
    const body = rows
      .slice(page * 40, page * 40 + 40)
      .map(({ i, line, t, selected, error, raw, dup, origin, matches, link }) => {
        if (error)
          return (
            '<tr><td>' +
            line +
            '</td><td colspan="3"><strong class="bad26">' +
            esc(error) +
            '</strong><br>' +
            esc(raw) +
            '</td></tr>'
          );
        return (
          '<tr><td><label><input type="checkbox" data-index="' +
          i +
          '" ' +
          (selected ? 'checked' : '') +
          '> ' +
          line +
          '</label></td><td><input class="concept26" type="text" maxlength="180" aria-label="Concepto de la fila ' +
          line +
          '" data-concept="' +
          i +
          '" value="' +
          esc(t.concept) +
          '"><small class="original26">' +
          (t.concept !== t.sourceConcept ? 'Original: ' + esc(t.sourceConcept) : '') +
          '</small>' +
          dateLabel(t.date) +
          ' · <span class="' +
          (dup ? 'flag26' : '') +
          '">' +
          esc(dup || origin || 'Nuevo') +
          '</span>' +
          (matches?.length
            ? '<select aria-label="Conciliar cuota de la fila ' +
              line +
              '" data-link="' +
              i +
              '">' +
              opt('', 'Sin vincular', link) +
              matches
                .map((c) => opt(c.id, 'Conciliar · ' + c.concept + ' · ' + dateLabel(c.date), link))
                .join('') +
              '</select>'
            : '') +
          '</td><td class="' +
          (t.type === 'income' ? 'plus26' : '') +
          '">' +
          amt(signed(t)) +
          '</td><td><select aria-label="Categoría de la fila ' +
          line +
          '" data-category="' +
          i +
          '">' +
          options(t) +
          '</select></td></tr>'
        );
      })
      .join('');
    $('ibList').innerHTML = body
      ? '<table><thead><tr><th>Fila</th><th>Concepto y fecha</th><th>Importe</th><th>Categoría</th></tr></thead><tbody>' +
        body +
        '</tbody></table>'
      : '<p>No hay filas en esta vista.</p>';
    $('ibList').scrollTop = 0;
    $('ibList').onkeydown = (e) => {
      if (e.key === 'Enter' && e.target.dataset.concept !== undefined && !e.isComposing) {
        e.preventDefault();
        e.target.blur();
      }
    };
    $('ibList').onchange = (e) => {
      const x = e.target;
      if (x.dataset.link !== undefined) {
        const r = this.rows[x.dataset.link];
        r.link = x.value;
        if (r.link) r.selected = false;
        return this.list(page);
      }
      if (x.dataset.index !== undefined) {
        const r = this.rows[x.dataset.index];
        r.selected = x.checked;
        if (r.link) {
          r.link = null;
          return this.list(page);
        }
      }
      if (x.dataset.category !== undefined) {
        this.changeCategory(this.rows[x.dataset.category], x.value);
        return this.renderRowEdits();
      }
      if (x.dataset.concept !== undefined) {
        this.editConcept(this.rows[x.dataset.concept], x.value);
        return this.renderRowEdits();
      }
      if (filter === 'marked' && x.dataset.index !== undefined) this.list(page);
      else this.totals();
    };
    $('ibPages').innerHTML =
      pages > 1
        ? '<button id="ibPrev">Anterior</button><span>' +
          (page + 1) +
          ' de ' +
          pages +
          '</span><button id="ibMore">Siguiente</button>'
        : '';
    if (pages > 1) {
      $('ibPrev').disabled = !page;
      $('ibMore').disabled = page === pages - 1;
      $('ibPrev').onclick = () => this.list(page - 1);
      $('ibMore').onclick = () => this.list(page + 1);
    }
    this.totals();
  }
  totals() {
    const selected = this.rows.filter((r) => r.selected),
      n = selected.length;
    let inc = 0,
      exp = 0,
      missing = 0;
    for (const { t } of selected) {
      if (!t.category) missing++;
      if (t.type === 'income') inc += cents(t.amount);
      else exp += cents(t.amount);
    }
    $('ibTotals').innerHTML = [
      ['Selección', n + ' de ' + this.rows.length],
      ['Ingresos', amt(inc)],
      ['Gastos', amt(exp)],
      ['Neto', amt(inc - exp)],
    ]
      .map(([k, v]) => '<div>' + k + '<strong>' + v + '</strong></div>')
      .join('');
    const links = this.rows.filter((r) => r.link).length;
    $('ibNext').textContent = 'Importar ' + n + (links ? ' · Conciliar ' + links : '');
    $('ibNext').disabled = (!n && !links) || !Number.isSafeInteger(inc + exp);
    $('ibNote').textContent =
      (missing
        ? missing + ' sin categoría. Se usará «Sin clasificar» y se creará si hace falta. '
        : '') +
      'Los importes futuros quedarán programados. El neto incluye todas las filas seleccionadas.';
  }
  async commit() {
    const a = this.a,
      selected = this.rows.filter((r) => r.selected),
      account = this.account;
    const links = this.rows.filter((r) => r.link);
    if (!this.live() || (!selected.length && !links.length) || this.busy) return;
    if (new Set(links.map((r) => r.link)).size !== links.length)
      return this.warn('Solo puedes asociar un cargo a cada cuota.');
    if (links.some((r) => !r.matches.some((c) => c.id === r.link) || r.selected))
      return this.warn('Revisa las cuotas seleccionadas.');
    if (a._locking || a.db.revision !== this.revision)
      return this.warn('Los datos han cambiado. Vuelve a preparar el extracto.');
    if (a.sync.conflict || (!a.demo && a.sync.base !== Sync.token()))
      return this.warn('Hay cambios en otra sesión. Resuélvelos antes de importar.');
    const repeats = selected.filter((r) => r.dup).length;
    const edits = new Map();
    for (const { originalKey } of selected)
      if (this.edits.has(originalKey)) edits.set(originalKey, this.edits.get(originalKey));
    const historical = this.historicalRenames(edits);
    const remembered = selected.filter(
      (r) => !edits.has(r.originalKey) && r.t.concept !== r.t.sourceConcept,
    ).length;
    if (
      !confirm(
        '¿Añadir ' +
          selected.length +
          ' movimientos a ' +
          a.p.accounts.find((x) => x.id === account).name +
          '?' +
          (links.length
            ? ' Se conciliarán ' +
              links.length +
              ' cuotas sin añadir gastos nuevos. Si el cargo es anterior se registrará en la fecha del cargo.'
            : '') +
          (repeats ? ' Incluyes ' + repeats + ' posibles duplicados.' : '') +
          (remembered
            ? ' Se aplicarán nombres recordados a ' + remembered + ' movimientos nuevos.'
            : '') +
          (historical.size
            ? ' Se renombrarán también ' + historical.size + ' movimientos ya guardados.'
            : '') +
          (edits.size
            ? ' Se recordará el nombre elegido de ' +
              edits.size +
              ' conceptos para futuras importaciones.'
            : '') +
          ' Podrás deshacer el lote completo.',
      )
    )
      return;
    this.busy = true;
    $('ibNext').disabled = true;
    const db = a.db,
      categories = db.categories.slice(),
      map = { ...a.p.map },
      checked = { ...a.p.checked };
    try {
      const paid = { ...a.p.paid },
        early216 = { ...a.p.early216 };
      for (const r of links) {
        const c = r.matches.find((c) => c.id === r.link);
        paid[c.id] = true;
        checked[c.id] = true;
        if (r.t.date < c.date) early216[c.id] = r.t.date;
      }
      const batch = selected.map(({ t }) => {
        const tx = { ...t, id: uid() };
        if (!tx.category) {
          let cat = categories.find((c) => c.name === 'Sin clasificar' && c.type === tx.type);
          if (!cat) {
            cat = {
              id: uid(),
              name: 'Sin clasificar',
              type: tx.type,
              icon: '🏷️',
              color: '#64748b',
              budget: 0,
              group: tx.type === 'income' ? 'savings' : 'wants',
            };
            categories.push(cat);
          }
          tx.category = cat.id;
        }
        map[tx.id] = account;
        if ($('ibChecked').checked && tx.date <= today()) checked[tx.id] = true;
        return tx;
      });
      const importNames = a.p.importNames
        .filter((rule) => !edits.has(Ledger.conceptKey(rule.original)))
        .concat([...edits.values()]);
      const transactions = db.transactions.map((t) => historical.get(t.id) || t).concat(batch);
      Integrity.check({
        ...db,
        transactions,
        categories,
        plus: { ...a.p, map, checked, importNames, paid, early216 },
      });
      a.p.importNames = importNames;
      db.transactions = transactions;
      db.categories = categories;
      a.p.map = map;
      a.p.checked = checked;
      if (links.length) {
        a.p.paid = paid;
        a.p.early216 = early216;
        a._loanTxCache = null;
      }
      this.dialog.close();
      a.renderAll();
      const saved = await a.saveData({
        silent: true,
        action: 'Importación · ' + batch.length + ' movimientos',
      });
      if (app !== a || !a.isVaultUnlocked()) return;
      if (a.activeTab === 'transactions') a.work.fill(['', 'all', account, 'all', 'all']);
      a.showToast(
        saved
          ? batch.length +
              ' movimientos añadidos' +
              (links.length ? ' · ' + links.length + ' cuotas conciliadas' : '') +
              (a.demo ? ' en la demo.' : ' · Puedes deshacer el lote.')
          : 'Lote añadido en memoria. Guardado en pausa. Conserva una copia.',
        saved ? 'success' : 'error',
      );
    } catch (e) {
      if (this.live()) {
        this.warn(e.message);
        $('ibNext').disabled = false;
        this.busy = false;
      } else if (app === a) a.showToast('Revisa el estado de guardado antes de continuar.', 'error');
    }
  }
}
