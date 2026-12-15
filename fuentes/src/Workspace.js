class FinanceWorkspace {
  constructor(a) {
    this.a = a;
    this.order = 0;
    this.dir = -1;
    this.selected = new Set();
    this.filters = [
      'tx-search-input',
      'tx-filter-period',
      'tx-by-account',
      'tx-filter-type',
      'tx-filter-category',
      'low25',
      'high25',
      'state25',
      'tag25',
      'dupe25',
    ];
    this.blocks = ['Disponible', 'Indicadores', 'Evolución y desglose', 'Agenda', 'Avisos'];
    this.media = matchMedia('(prefers-color-scheme: dark)');
    this.media.addEventListener(
      'change',
      () => {
        if (safeStorageGet('apple_vault_theme') === 'system') this.theme('system');
      },
      { signal: a.events.signal },
    );
    this.hidden = false;
    const tools = document.querySelector('.tx-tools');
    tools.insertAdjacentHTML(
      'beforeend',
      `<button id="options25" type="button" class="chip25" aria-expanded="false">Filtros +</button><div id="more25" hidden>
 <input id="low25" type="number" step=".01" min="0" placeholder="Desde €" aria-label="Importe mínimo">
 <input id="high25" type="number" step=".01" min="0" placeholder="Hasta €" aria-label="Importe máximo">
 <select id="state25" aria-label="Estado"><option value="">Todos los estados</option>${['Confirmado', 'Pendiente', 'Programado', 'Vencido', 'Conciliado'].map((x) => opt(x, x)).join('')}</select>
 <input id="tag25" placeholder="Etiqueta" aria-label="Etiqueta"><label><input id="dupe25" type="checkbox"> Posibles duplicados</label>
 <button class="chip25" id="rules25">Reglas</button><select id="fav25" aria-label="Filtros favoritos"></select><button class="chip25" id="keep25">Guardar filtro</button><button class="chip25" id="forget25">Quitar favorito</button><button class="chip25" id="clear25">Limpiar</button></div>`,
    );
    this.views = new MovementViews(this);
    tools.after(Object.assign(document.createElement('div'), { id: 'bar25', className: 'bar25' }));
    $('options25').onclick = () => {
      $('more25').hidden = !$('more25').hidden;
      $('options25').setAttribute('aria-expanded', !$('more25').hidden);
    };
    $('more25').oninput = (e) => {
      if (e.target.id !== 'fav25') this.draw();
    };
    $('rules25').onclick = () => this.rules();
    $('keep25').onclick = () => {
      const name = prompt('Nombre del filtro')?.trim();
      if (!name) return;
      this.p.favorites[uid()] = JSON.stringify({
        mode216: this.views.mode,
        name: name.slice(0, 55),
        values: this.filters.map((id) => (id === 'dupe25' ? $(id).checked : $(id).value)),
      });
      a.commit();
    };
    $('forget25').onclick = () => {
      if ($('fav25').value && confirm('¿Quitar este favorito?')) {
        delete this.p.favorites[$('fav25').value];
        a.commit();
      }
    };
    $('fav25').onchange = () => {
      const f = this.fav($('fav25').value);
      if (f) {
        const mode = MovementViews.states.findIndex((states) => states.includes(f.values[7]));
        this.views.switch([0, 1, 2].includes(f.mode216) ? f.mode216 : Math.max(0, mode));
        this.fill(f.values);
      }
    };
    $('clear25').onclick = () => this.fill(['', 'all', '', 'all', 'all']);
    document
      .querySelectorAll('.transactions-table-scroll table')[0]
      .querySelectorAll('thead th')
      .forEach((el, i) => {
        if (i > 4) return;
        const label = el.textContent;
        el.innerHTML = '<button>' + esc(label) + '</button>';
        el.firstChild.onclick = () => this.sort(i);
      });
    $('tx-group').addEventListener('change', () => {
      if ($('tx-group').checked) this.sort(0, true);
    });
    const h = $('lock-access');
    for (const [key, name, ic, fn] of [
      ['find25', 'Buscar · Ctrl o ⌘ K', 'magnifying-glass', () => this.search()],
      ['hide25', 'Ocultar importes', 'eye', () => this.privacy()],
      ['rail25', 'Plegar menú', 'bars', () => this.set('fold', !this.get('fold'))],
    ]) {
      const b = document.createElement('button');
      b.id = key;
      b.className = 'top-icon';
      b.title = name;
      b.setAttribute('aria-label', name);
      b.innerHTML = icon(ic);
      b.onclick = fn;
      h.before(b);
    }
    a.listen(document, 'keydown', (e) => {
      if (this.hidden && e.key.toLowerCase() !== 'h') return;
      if (
        !a.isVaultUnlocked() ||
        !(e.ctrlKey || e.metaKey) ||
        e.altKey ||
        document.querySelector('dialog[open]') ||
        !$('modal-container').classList.contains('hidden')
      )
        return;
      if (e.key.toLowerCase() === 'k') {
        e.preventDefault();
        this.search();
      }
      if (e.shiftKey && e.key.toLowerCase() === 'h') {
        e.preventDefault();
        this.privacy();
      }
    });
    a.events.signal.addEventListener(
      'abort',
      () => {
        document.body.classList.remove('private25', 'compact25', 'fold25');
        this.results = [];
        this.selected.clear();
      },
      { once: true },
    );
  }
  get p() {
    return this.a.p;
  }
  get(key, d = false) {
    try {
      return JSON.parse(safeStorageGet('gf25.' + key) ?? 'null') ?? d;
    } catch {
      return d;
    }
  }
  set(key, v) {
    safeStorageSet('gf25.' + key, JSON.stringify(v));
    this.a.renderAll();
  }
  theme(v) {
    safeStorageSet('apple_vault_theme', v);
    this.a.applyTheme();
    if (this.a.isVaultUnlocked()) this.a.renderAll();
  }
  start() {
    let k = this.get('start', 'home');
    return Object.hasOwn(PAGES, k) ? k : 'home';
  }
  privacy() {
    this.hidden = !this.hidden;
    document.body.classList.toggle('private25', this.hidden);
    for (const el of document.querySelectorAll(
      '#app-container>aside,#main-viewport,#subnav,#dock,#app-container main header>div:first-child',
    ))
      el.inert = this.hidden;
    const b = $('hide25');
    b.innerHTML = icon(this.hidden ? 'eye-slash' : 'eye');
    b.title = this.hidden ? 'Mostrar datos' : 'Ocultar importes';
    b.setAttribute('aria-label', b.title);
  }
  refresh() {
    for (const k of ['compact', 'fold']) document.body.classList.toggle(k + '25', !!this.get(k));
    if (this.a.activeTab !== 'transactions') {
      this.selected.clear();
      this.results = null;
    }
  }
  settings() {
    $('inside-prefs').insertAdjacentHTML(
      'beforeend',
      `<div class="prefs-row"><label for="start25">Abrir en</label><select id="start25">${Object.entries(
        PAGES,
      )
        .map(([v, n]) => opt(v, n, this.start()))
        .join('')}</select></div>
 <label class="tick"><input id="dense25" type="checkbox" ${this.get('compact') ? 'checked' : ''}> Vista compacta</label>
 <div class="prefs-row"><label for="primary25">Gráfico de Inicio</label><select id="primary25">${[
   ['flows', 'Ingresos y gastos'],
   ['balance', 'Balance mensual'],
   ['expense', 'Solo gastos'],
 ]
   .map(([k, v]) => opt(k, v, this.get('primary', 'flows')))
   .join('')}</select></div>
 <button class="chip25" id="arrange25" >Personalizar Inicio</button><p class="hint">Ctrl o ⌘ K para buscar · Ctrl o ⌘ Mayús H para ocultar datos en pantalla.</p>`,
    );
    $('primary25').onchange = (e) => this.set('primary', e.target.value);
    $('start25').onchange = (e) => this.set('start', e.target.value);
    $('dense25').onchange = (e) => this.set('compact', e.target.checked);
    $('arrange25').onclick = () => this.arrange();
  }
  layout(root) {
    const parts = [...root.children];
    parts[1]?.classList.add('summary212');
    const routes = ['accounts', 'forecast', 'averages'];
    parts[1]?.querySelectorAll('.metric').forEach((item, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = item.className;
      b.innerHTML = item.innerHTML;
      b.onclick = () => this.a.switchTab(routes[i]);
      item.replaceWith(b);
    });
    for (const i of this.get('order', [0, 1, 2, 3, 4]))
      if (parts[i]) {
        root.append(parts[i]);
        parts[i].hidden = this.get('off', []).includes(i);
      }
    const metrics = root.querySelectorAll('.metrics .metric');
    metrics.forEach((m, i) => (m.hidden = this.get('metrics', []).includes(i)));
  }
  dialog(title, content) {
    const d = $('editor');
    d.onclose = null;
    d.innerHTML =
      '<div class="cap"><h3>' +
      esc(title) +
      '</h3><button aria-label="Cerrar" onclick="this.closest(\'dialog\').close()">' +
      icon('xmark') +
      '</button></div><div class="desk25">' +
      content +
      '</div>';
    d.showModal();
    return d;
  }
  arrange() {
    let list = this.get('order', [0, 1, 2, 3, 4]),
      off = new Set(this.get('off', [])),
      ms = new Set(this.get('metrics', []));
    const d = this.dialog(
      'Personalizar Inicio',
      '<p>Arrastra los bloques o usa las flechas. Desmarca los que quieras ocultar.</p><div id="blocks25"></div><strong>Indicadores</strong>' +
        ['Saldo actual', 'Cierre estimado', 'Balance del mes']
          .map(
            (t, i) =>
              '<label><input type="checkbox" data-metric="' +
              i +
              '" ' +
              (ms.has(i) ? '' : 'checked') +
              '> ' +
              t +
              '</label>',
          )
          .join('') +
        '<button id="apply25" class="act primary">Aplicar</button>',
    );
    const move = (i, j) => {
      if (j < 0 || j >= list.length) return;
      list.splice(j, 0, list.splice(i, 1)[0]);
      render();
    };
    let drag;
    const render = () => {
      $('blocks25').innerHTML = list
        .map(
          (i) =>
            '<div class="block25" draggable="true"><label><input type="checkbox" ' +
            (off.has(i) ? '' : 'checked') +
            '> ' +
            this.blocks[i] +
            '</label><button aria-label="Subir">↑</button><button aria-label="Bajar">↓</button></div>',
        )
        .join('');
      [...$('blocks25').children].forEach((el, j) => {
        const i = list[j];
        el.ondragstart = () => (drag = j);
        el.ondragover = (e) => e.preventDefault();
        el.ondrop = (e) => {
          e.preventDefault();
          move(drag, j);
        };
        el.querySelector('input').onchange = (e) => (e.target.checked ? off.delete(i) : off.add(i));
        el.children[1].onclick = () => move(j, j - 1);
        el.children[2].onclick = () => move(j, j + 1);
      });
    };
    render();
    d.querySelectorAll('[data-metric]').forEach(
      (el, i) => (el.onchange = () => (el.checked ? ms.delete(i) : ms.add(i))),
    );
    $('apply25').onclick = () => {
      if (ms.size === 3) off.add(1);
      if (off.size === 5) return alert('Deja al menos un bloque visible.');
      for (const [k, v] of Object.entries({ order: list, off: [...off], metrics: [...ms] }))
        safeStorageSet('gf25.' + k, JSON.stringify(v));
      d.close();
      this.a.switchTab('home');
    };
  }
  search() {
    const d = this.dialog(
      'Buscar en la bóveda',
      '<input id="query25" placeholder="Sección, concepto, nota o etiqueta" autocomplete="off"><div id="matches25"></div>',
    );
    const norm = (x) =>
      String(x)
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');
    const run = () => {
      const q = norm($('query25').value.trim()),
        m = $('matches25');
      m.replaceChildren();
      const add = (name, fn) => {
        const b = document.createElement('button');
        b.textContent = name;
        b.onclick = () => {
          d.close();
          fn();
        };
        m.append(b);
      };
      for (const [k, n] of Object.entries(PAGES))
        if (norm(n).includes(q)) add(n, () => this.a.switchTab(k));
      if (q)
        for (const t of this.a
          .getAllTransactions()
          .filter((t) => norm([t.concept, t.notes, this.p.tags[t.id]]).includes(q))
          .sort((a, b) => b.date.localeCompare(a.date))
          .slice(0, 30))
          add(dateLabel(t.date) + ' · ' + t.concept + ' · ' + amt(signed(t)), () =>
            t.loanId ? this.a.openLoanFromTransaction(t.loanId) : this.a.editTransactionModal(t.id),
          );
      if (!m.children.length) m.textContent = 'Sin resultados.';
    };
    $('query25').oninput = run;
    $('query25').onkeydown = (e) => {
      if (e.key === 'Enter') $('matches25').querySelector('button')?.click();
    };
    run();
    $('query25').focus();
  }
  fav(k) {
    try {
      let f = JSON.parse(this.p.favorites[k]);
      return Array.isArray(f.values) ? f : null;
    } catch {
      return null;
    }
  }
  fill(values) {
    $('fav25').value = values.length === 5 ? '' : $('fav25').value;
    this.filters.forEach((id, i) => {
      const e = $(id);
      if (id === 'dupe25') e.checked = !!values[i];
      else {
        e.value = values[i] ?? '';
        if (e.selectedIndex === -1) e.selectedIndex = 0;
      }
    });
    this.draw();
  }
  criteria() {
    return this.filters.slice(5).map((k) => (k === 'dupe25' ? $(k).checked : $(k).value));
  }
  draw() {
    this.a.renderTransactionsTable();
  }
  sort(i, reset = false) {
    this.dir = reset ? -1 : this.order === i ? -this.dir : i === 0 || i === 4 ? -1 : 1;
    this.order = i;
    if (i !== 0) {
      $('tx-group').checked = false;
      safeStorageSet('gf.days', '0');
    }
    this.a.txPage = 0;
    this.draw();
  }
  key(t, account = this.a.accountId(t)) {
    return JSON.stringify([
      account,
      t.type,
      t.date,
      cents(t.amount),
      t.concept.trim().toLowerCase().replace(/\s+/g, ' '),
    ]);
  }
  filter(txs) {
    const [lo, hi, state, tag, dupe] = this.criteria(),
      fav = $('fav25'),
      v = fav.value;
    fav.innerHTML =
      '<option value="">Favoritos</option>' +
      Object.keys(this.p.favorites)
        .map((k) => opt(k, this.fav(k)?.name || 'Filtro', v))
        .join('');
    const counts = new Map();
    if (dupe)
      for (const t of this.a.getAllTransactions()) {
        const k = this.key(t);
        counts.set(k, (counts.get(k) || 0) + 1);
      }
    const rows = txs.filter(
      (t) =>
        (!lo || t.amount >= +lo) &&
        (!hi || t.amount <= +hi) &&
        (!state || (t.state218 || this.a.state(t)) === state) &&
        (!tag ||
          String(this.p.tags[t.id] || '')
            .toLowerCase()
            .includes(tag.trim().toLowerCase())) &&
        (!dupe || counts.get(this.key(t)) > 1),
    );
    const names = new Map(this.a.db.categories.map((c) => [c.id, c.name]));
    const value = (t) =>
      [t.date, t.concept, names.get(t.category) || '', t.recurrence, t.amount][this.order];
    rows
      .reverse()
      .sort(
        (a, b) =>
          this.dir *
          (this.order === 4
            ? a.amount - b.amount
            : String(value(a)).localeCompare(String(value(b)), 'es')),
      );
    this.results = rows;
    $('options25').textContent = this.criteria().some(Boolean) ? 'Filtros activos' : 'Filtros +';
    document.querySelectorAll('#tab-transactions thead th').forEach((th, i) => {
      if (i < 5) {
        th.setAttribute(
          'aria-sort',
          i === this.order ? (this.dir === 1 ? 'ascending' : 'descending') : 'none',
        );
        th.firstChild.textContent =
          ['Fecha', 'Concepto', 'Categoría', 'Recurrencia', 'Importe'][i] +
          (this.order === i ? (this.dir === 1 ? ' ↑' : ' ↓') : '');
      }
    });
    return rows;
  }
  page(txs) {
    this.manual = txs.filter((t) => !t.loanId && !t.preview216);
    this.selected.clear();
    this.bar();
  }
  bar() {
    const n = this.selected.size;
    $('bar25').innerHTML =
      '<label><input type="checkbox" id="page25"> ' +
      (n ? n + ' seleccionados' : this.results.length + ' movimientos') +
      '</label>' +
      (n
        ? '<button class="chip25" id="batch25">Editar selección</button><button class="chip25 danger25" id="del25">Papelera</button>'
        : '<select aria-label="Ordenar por" id="sort25">' +
          ['Fecha', 'Concepto', 'Categoría', 'Recurrencia', 'Importe']
            .map((s, i) => opt(i, s, this.order))
            .join('') +
          '</select><button id="dir25" aria-label="Invertir orden">' +
          (this.dir === 1 ? '↑' : '↓') +
          '</button>');
    const page = $('page25');
    page.disabled = !this.manual.length;
    page.title = 'Seleccionar movimientos manuales de esta página';
    page.checked = n > 0 && n === this.manual.length;
    page.indeterminate = n > 0 && !page.checked;
    page.onchange = () => {
      this.selected = new Set(page.checked ? this.manual.map((t) => t.id) : []);
      document.querySelectorAll('.pick25').forEach((e) => (e.checked = page.checked));
      this.bar();
    };
    if (n) {
      $('batch25').onclick = () => this.bulk();
      $('del25').onclick = () => this.bulk(true);
    } else {
      $('sort25').onchange = (e) => this.sort(+e.target.value);
      $('dir25').onclick = () => this.sort(this.order);
    }
  }
  row(tr, t) {
    if (this.views.action(tr, t)) return;
    const cell = tr.cells[1],
      b = document.createElement('input');
    b.type = 'checkbox';
    b.className = 'pick25';
    b.setAttribute('aria-label', 'Seleccionar ' + t.concept);
    b.onchange = () => {
      if (b.checked) this.selected.add(t.id);
      else this.selected.delete(t.id);
      this.bar();
    };
    cell.firstElementChild.prepend(b);
    if (this.p.tags[t.id] || this.p.receipts[t.id])
      cell.insertAdjacentHTML(
        'beforeend',
        '<small class="tag25">' +
          (this.p.receipts[t.id] ? icon('paperclip') + ' ' : '') +
          esc(this.p.tags[t.id] || '') +
          '</small>',
      );
    const m = document.createElement('button');
    m.title = 'Más opciones';
    m.setAttribute('aria-label', 'Opciones de ' + t.concept);
    m.innerHTML = icon('ellipsis');
    m.onclick = () => this.actions(t);
    tr.cells[5].prepend(m);
  }

  bulk(remove = false) {
    const a = this.a,
      p = this.p,
      rows = this.manual.filter((t) => this.selected.has(t.id));
    if (!rows.length) return;
    if (remove) {
      if (
        !confirm(
          '¿Enviar ' + rows.length + ' movimientos a la papelera? Podrás recuperarlos en Mi bóveda.',
        )
      )
        return;
      p.trash.unshift(...rows);
      a.db.transactions = a.db.transactions.filter((t) => !this.selected.has(t.id));
      return a.commit();
    }
    const same = rows.every((t) => t.type === rows[0].type);
    const d = this.dialog(
      'Editar ' + rows.length + ' movimientos',
      '<label>Cuenta<select id="acc25"><option value="">Sin cambios</option>' +
        a.accountsSelect('') +
        '</select></label>' +
        (same
          ? '<label>Categoría<select id="cat25"><option value="">Sin cambios</option>' +
            this.categories(rows[0].type) +
            '</select></label>'
          : '<p>Selecciona solo ingresos o solo gastos para cambiar la categoría.</p>') +
        '<label>Estado<select id="status25"><option value="">Sin cambios</option><option>Confirmado</option><option>Pendiente</option><option>Conciliado</option></select></label><label>Añadir etiquetas<input id="append25" maxlength="100" placeholder="Viajes, casa…"></label><p>Cambiar la cuenta retira la conciliación anterior. Las fechas futuras seguirán programadas.</p><button class="act primary" id="commit25">Aplicar cambios</button>',
    );
    $('commit25').onclick = () => {
      const state = $('status25').value,
        acc = $('acc25').value,
        cat = $('cat25')?.value,
        tags = $('append25').value.trim();
      if (!acc && !cat && !state && !tags) return d.close();
      if (['Confirmado', 'Conciliado'].includes(state) && rows.some((t) => t.date > today()))
        return alert('Hay movimientos futuros. Retíralos de la selección para confirmar o conciliar.');
      if (!confirm('¿Aplicar estos cambios a ' + rows.length + ' movimientos?')) return;
      for (const t of rows) {
        if (acc && a.accountId(t) !== acc) {
          p.map[t.id] = acc;
          delete p.checked[t.id];
        }
        if (cat) t.category = cat;
        if (state) {
          p.pending[t.id] = state === 'Pendiente';
          p.checked[t.id] = state === 'Conciliado';
        }
        if (tags)
          p.tags[t.id] = [
            ...new Set(
              [p.tags[t.id] || '', tags]
                .join(',')
                .split(',')
                .map((x) => x.trim())
                .filter(Boolean),
            ),
          ].join(', ');
      }
      d.close();
      a.commit();
    };
  }
  categories(type, x) {
    return this.a.db.categories
      .filter((c) => c.type === type && (!c.off215 || c.id === x))
      .map((c) => opt(c.id, c.name, x))
      .join('');
  }
  actions(t) {
    const a = this.a,
      p = this.p,
      id = t.id;
    const allow = t.type === 'expense' && t.recurrence === 'none' && cents(t.amount) > 1;
    const d = this.dialog(
      t.concept,
      '<p>' +
        dateLabel(t.date) +
        ' · ' +
        amt(signed(t)) +
        ' · ' +
        a.state(t) +
        '</p><button class="act" id="copy25">Duplicar movimiento</button>' +
        (allow ? '<button class="act" id="divide25">Dividir gasto</button>' : '') +
        (t.date <= today()
          ? '<button class="act" id="check25">' +
            (p.checked[id] ? 'Retirar conciliación' : 'Marcar como conciliado') +
            '</button>'
          : '') +
        '<button class="act" id="file25">' +
        (p.receipts[id] ? 'Gestionar justificante' : 'Adjuntar justificante') +
        '</button>',
    );
    $('copy25').onclick = () => {
      d.close();
      a.openTransactionModal(null, { ...t, date: today(), recurrence: 'none' });
    };
    if ($('check25'))
      $('check25').onclick = () => {
        p.checked[id] = !p.checked[id];
        p.pending[id] = false;
        d.close();
        a.commit();
      };
    if (allow) $('divide25').onclick = () => this.split(t);
    $('file25').onclick = () => this.receipt(t);
  }
  split(t) {
    const a = this.a,
      p = this.p,
      total = cents(t.amount);
    const d = this.dialog(
      'Dividir gasto',
      '<p>' +
        esc(t.concept) +
        ' · ' +
        amt(total) +
        '</p><p>Se crearán dos movimientos independientes. El justificante quedará en el primero. Se conservarán la fecha, la cuenta y las etiquetas.</p><label>Primera categoría<select id="first25">' +
        this.categories('expense', t.category) +
        '</select></label><label>Importe en euros<input id="share25" type="number" step=".01" min=".01" max="' +
        (total - 1) / 100 +
        '" value="' +
        (Math.floor(total / 2) / 100).toFixed(2) +
        '"></label><label>Segunda categoría<select id="second25">' +
        this.categories('expense') +
        '</select></label><strong id="rest25"></strong><button class="act primary" id="do25">Dividir</button>',
    );
    const share = $('share25'),
      value = () => cents(share.valueAsNumber);
    share.oninput = () => {
      $('rest25').textContent =
        share.value && share.validity.valid
          ? 'Segundo importe · ' + amt(total - value())
          : 'Introduce un importe inferior al total.';
    };
    share.oninput();
    $('do25').onclick = () => {
      const n = value(),
        category = $('second25').value;
      if (
        !share.validity.valid ||
        !Number.isSafeInteger(n) ||
        n <= 0 ||
        n >= total ||
        !category ||
        !$('first25').value
      )
        return alert('Revisa los importes y las categorías.');
      const next = { ...t, id: uid(), amount: (total - n) / 100, category };
      for (const k of ['tags', 'checked', 'pending', 'map'])
        if (Object.hasOwn(p[k], t.id)) p[k][next.id] = p[k][t.id];
      t.amount = n / 100;
      t.category = $('first25').value;
      a.db.transactions.push(next);
      d.close();
      a.commit();
    };
  }
  receipt(t) {
    const id = t.id,
      p = this.p,
      a = this.a,
      old = p.receipts[id];
    const d = this.dialog(
      'Justificante',
      '<p>PDF, JPEG o PNG de hasta 1 MB. Se guarda dentro de la bóveda y aumenta el tamaño de las copias.</p>' +
        (old
          ? '<button class="act" id="download25">Descargar sin cifrar</button><button class="act" id="drop25">Quitar justificante</button>'
          : '') +
        '<input id="upload25" type="file" accept="image/png,image/jpeg,application/pdf"><button id="attach25" class="act primary">Guardar justificante</button>',
    );
    if (old) {
      $('download25').onclick = () => {
        const match = /^data:(image\/png|image\/jpeg|application\/pdf);base64,[a-zA-Z0-9+/]+=*$/.exec(
          old,
        );
        if (!match) return alert('Formato no reconocido.');
        const link = document.createElement('a');
        link.download = 'Justificante-' + t.date + '.' + match[1].split('/')[1];
        link.href = old;
        link.click();
      };
      $('drop25').onclick = () => {
        if (confirm('¿Quitar este justificante?')) {
          delete p.receipts[id];
          d.close();
          a.commit();
        }
      };
    }
    const field = $('upload25');
    $('attach25').onclick = async () => {
      const f = field.files[0];
      if (
        !f ||
        !['image/png', 'image/jpeg', 'application/pdf'].includes(f.type) ||
        !f.size ||
        f.size > 1000000
      )
        return alert('Selecciona un PDF, PNG o JPEG válido de hasta 1 MB.');
      const reader = new FileReader();
      reader.onload = () => {
        if (app !== a || !d.open || !field.isConnected || a.p !== p) return;
        const size =
          Object.entries(p.receipts).reduce((n, [k, v]) => n + (k === id ? 0 : v.length), 0) +
          reader.result.length;
        if (size > 6000000) return alert('Los adjuntos superan el límite conjunto de 4,5 MB.');
        p.receipts[id] = reader.result;
        d.close();
        a.commit();
      };
      reader.onerror = () => alert('No se pudo leer el archivo.');
      reader.readAsDataURL(f);
    };
  }
  rules() {
    const d = this.dialog(
      'Reglas de clasificación',
      '<p>Al crear un movimiento, se propondrá la categoría de la coincidencia más larga del mismo tipo. Puedes cambiarla antes de guardar.</p><input id="pattern25" maxlength="70" placeholder="El concepto contiene…"><select id="target25">' +
        this.a.db.categories
          .filter((c) => !c.off215)
          .map((c) => opt(c.id, (c.type === 'expense' ? 'Gasto · ' : 'Ingreso · ') + c.name))
          .join('') +
        '</select><button class="act primary" id="newRule25">Crear regla</button><div id="list25"></div>',
    );
    const render = () => {
      const list = $('list25');
      list.replaceChildren();
      for (const [id, value] of Object.entries(this.p.rules)) {
        const [cat, pattern] = value.split('\n');
        const el = document.createElement('div');
        el.className = 'block25';
        el.innerHTML =
          '<label>' +
          esc(pattern) +
          ' → ' +
          esc(this.a.db.categories.find((c) => c.id === cat)?.name || 'Sin categoría') +
          '</label><button>Quitar</button>';
        el.querySelector('button').onclick = () => {
          delete this.p.rules[id];
          this.a.commit();
          render();
        };
        list.append(el);
      }
    };
    $('newRule25').onclick = () => {
      const text = $('pattern25').value.trim(),
        target = $('target25').value;
      if (!text || !target) return alert('Completa la regla.');
      const cat = this.a.db.categories.find((c) => c.id === target);
      const match = Object.entries(this.p.rules).find(([id, value]) => {
        const [key, x] = value.split('\n');
        return (
          x?.toLowerCase() === text.toLowerCase() &&
          this.a.db.categories.find((c) => c.id === key)?.type === cat.type
        );
      });
      this.p.rules[match?.[0] || uid()] = target + '\n' + text;
      $('pattern25').value = '';
      this.a.commit();
      render();
    };
    render();
  }
  extras(source, edit) {
    if (!edit) {
      const input = $('tx-concept'),
        category = $('tx-category'),
        hint = document.createElement('small');
      category.after(hint);
      let manual = false,
        previous = null;
      const apply = () => {
        if (manual) return;
        const found = Object.values(this.p.rules)
          .map((v) => v.split('\n'))
          .filter(
            ([id, text]) =>
              text &&
              input.value.toLowerCase().includes(text.toLowerCase()) &&
              [...category.options].some((o) => o.value === id),
          )
          .sort((a, b) => b[1].length - a[1].length)[0];
        if (found) {
          previous ??= category.value;
          category.value = found[0];
          hint.textContent = 'Regla · ' + found[1];
        } else if (previous !== null) {
          category.value = previous;
          previous = null;
          hint.textContent = '';
        }
      };
      input.addEventListener('input', apply);
      category.onchange = () => {
        manual = true;
        hint.textContent = '';
      };
      $('tx-type').onchange = () => {
        manual = false;
        previous = null;
        hint.textContent = '';
        queueMicrotask(apply);
      };
    }

    const id = source?.id;
    $('tx-form').lastElementChild.insertAdjacentHTML(
      'beforebegin',
      '<label>Etiquetas<input class="apple-input" id="labels25" placeholder="Casa, viaje…" value="' +
        esc(this.p.tags[id] || '') +
        '"></label><label class="conc25"><input type="checkbox" id="reconcile25" ' +
        (edit && this.p.checked[id] ? 'checked' : '') +
        '> Conciliado con el banco</label>',
    );
    $('tx-pending').onchange = () => {
      if ($('tx-pending').checked) $('reconcile25').checked = false;
    };
    $('reconcile25').onchange = () => {
      if ($('reconcile25').checked) $('tx-pending').checked = false;
    };
    for (const key of ['tx-account', 'tx-amount', 'tx-date'])
      $(key).addEventListener('input', () => ($('reconcile25').checked = false));
  }
  saveExtras(id, existing, t) {
    const reconciled = $('reconcile25').checked;
    if (reconciled && t.date > today()) {
      alert('No se puede conciliar un movimiento futuro.');
      return false;
    }
    const key = this.key(t, $('tx-account').value);
    if (
      !existing &&
      this.a.getAllTransactions().some((x) => this.key(x) === key) &&
      !confirm(
        'Ya existe un movimiento con la misma cuenta, fecha, concepto, tipo e importe. ¿Guardar otra copia?',
      )
    )
      return false;
    const tags = $('labels25').value.trim();
    if (tags) this.p.tags[id] = tags;
    else delete this.p.tags[id];
    if (reconciled) this.p.checked[id] = true;
    else delete this.p.checked[id];
    return true;
  }
}
