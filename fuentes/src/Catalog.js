// Solo se instala desde el flujo explícito de creación.
class Catalog {
  static groups = [
    [
      'Ingresos',
      'income',
      [
        ['salario', 'Nómina', 'briefcase'],
        ['autonomo', 'Trabajo autónomo', 'laptop'],
        ['dividendos', 'Inversiones y dividendos', 'chart-line'],
        ['alquileres', 'Alquileres', 'house'],
        ['ayudas', 'Regalos y ayudas', 'gift'],
        ['devoluciones', 'Devoluciones', 'rotate-left'],
        ['bizum_in', 'Bizum y Transferencias', 'mobile-screen-button'],
        ['otros_in', 'Otros ingresos', 'wallet'],
      ],
    ],
    [
      'Gastos',
      'expense',
      [
        ['vivienda', 'Vivienda', 'house'],
        ['hogar', 'Hogar', 'couch'],
        ['alimentacion', 'Supermercados y Alimentación', 'cart-shopping'],
        ['facturas', 'Facturas', 'receipt'],
        ['suscripciones', 'Servicios y Suscripciones', 'mobile-screen-button', 'wants'],
        ['transporte', 'Transporte', 'car'],
        ['combustible', 'Combustible', 'gas-pump'],
        ['reparaciones', 'Mantenimiento y Reparaciones', 'screwdriver-wrench'],
        ['seguros', 'Seguros', 'shield-halved'],
        ['prestamos', 'Préstamos y Financiación', 'building-columns'],
        ['impuestos', 'Impuestos y Tasas', 'landmark'],
        ['salud', 'Salud y Bienestar', 'heart-pulse'],
        ['deporte', 'Deporte', 'dumbbell', 'wants'],
        ['estudios', 'Estudios y Formación', 'graduation-cap'],
        ['ropa', 'Ropa, Calzado y Complementos', 'shirt'],
        ['bares', 'Cafeterías, Bares y Restaurantes', 'utensils', 'wants'],
        ['videojuegos', 'Videojuegos', 'gamepad', 'wants'],
        ['ocio', 'Ocio y Entretenimiento', 'film', 'wants'],
        ['loterias', 'Loterías y Apuestas', 'ticket', 'wants'],
        ['viajes', 'Viajes', 'plane', 'wants'],
        ['eventos', 'Bodas, Bautizos y Comuniones', 'ring', 'wants'],
        ['regalos', 'Regalos', 'gift', 'wants'],
        ['mascotas', 'Mascotas', 'paw'],
        ['compras', 'Compras', 'bag-shopping', 'wants'],
        ['bizum_out', 'Bizum y Transferencias', 'mobile-screen-button', 'wants'],
        ['otros_out', 'Otros gastos', 'box', 'wants'],
      ],
    ],
    [
      'Ahorro e inversión',
      'reserve',
      [
        ['ahorro', 'Ahorro', 'piggy-bank'],
        ['inversion', 'Inversiones', 'chart-pie'],
        ['emergencia', 'Fondo de emergencia', 'life-ring'],
      ],
    ],
  ];
  static palette =
    '179870 258464 059288 40835b 158f9c 207e92 107448 569841 366be0 c07035 ed8124 8965db 546dd9 247cb7 cc5b37 67748c 127e8b 4a58c3 734ea1 de506c 27a782 4864cc a459b5 c44e80 6953dc ab4768 b6721b 248fb9 c85d98 d05556 898437 9357cb 19749e 697991'.split(
      ' ',
    );
  static items = this.groups.flatMap(([, type, rows]) =>
    rows.map(([key, name, glyph, group]) => ({
      id: 'cat_' + key,
      name,
      glyph,
      type,
      group: group || (type === 'income' ? 'savings' : 'needs'),
    })),
  );
  static key(name) {
    return name
      .normalize('NFD')
      .replace(/\p{M}/gu, '')
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, ' ')
      .trim();
  }
  static defaults() {
    return this.items
      .filter((x) => x.type !== 'reserve')
      .map(({ glyph, ...c }, i) => ({ ...c, icon: '', color: '#' + this.palette[i], budget: 0 }));
  }
  static wizard() {
    return (
      '<details class="choose215"><summary>Personalizar categorías <small id="count215">37 de 37</small></summary><p>Elige las que quieras usar. Los presupuestos empiezan a cero.</p>' +
      this.groups
        .map(
          ([label, type]) =>
            '<fieldset><legend>' +
            label +
            '</legend>' +
            (type === 'reserve'
              ? '<p>Se crean como cuentas a cero. Usa transferencias internas para ahorrar sin sumar gastos.</p>'
              : '') +
            this.items
              .filter((x) => x.type === type)
              .map(
                (x) =>
                  '<label><input type="checkbox" checked value="' +
                  x.id +
                  '" onchange="Catalog.count()">' +
                  icon(x.glyph) +
                  x.name +
                  '</label>',
              )
              .join('') +
            '</fieldset>',
        )
        .join('') +
      '</details>'
    );
  }
  static count() {
    $('count215').textContent = document.querySelectorAll('.choose215 input:checked').length + ' de 37';
  }
  static selection() {
    return new Set([...document.querySelectorAll('.choose215 input:checked')].map((e) => e.value));
  }
  static install(db, ids) {
    db.plus = Ledger.read();
    db.plus.catalog215 = 'manual';
    db.categories = this.defaults().filter((c) => ids.has(c.id));
    this.reserves(db, ids);
  }
  static reserves(db, ids) {
    for (const x of this.items.filter((x) => x.type === 'reserve' && ids.has(x.id))) {
      if (!db.plus.accounts.some((a) => a.id === x.id || this.key(a.name) === this.key(x.name)))
        db.plus.accounts.push({
          id: x.id,
          name: x.name,
          kind: x.id === 'cat_inversion' ? 'Inversión' : 'Ahorro',
          opening: 0,
        });
    }
  }
  static glyph(c) {
    const preset =
      this.items.find((x) => x.glyph === c.glyph215) || this.items.find((x) => x.id === c.id);
    return c.icon ? esc(c.icon) : icon(c.glyph215 === 'tag' ? 'tag' : preset?.glyph || 'tag');
  }
  static label(db, c) {
    const parent = c.parent215 && db.categories.find((p) => p.id === c.parent215);
    return (parent ? parent.name + ' › ' : '') + c.name;
  }
  static sorted(db) {
    const list = db.categories.slice(),
      mode = db.plus.catalog215 || 'manual';
    if (mode === 'alpha') list.sort((a, b) => this.label(db, a).localeCompare(this.label(db, b), 'es'));
    if (mode === 'usage') {
      const freq = new Map();
      for (const t of db.transactions) freq.set(t.category, (freq.get(t.category) || 0) + 1);
      list.sort((a, b) => (freq.get(b.id) || 0) - (freq.get(a.id) || 0));
    }
    if (mode === 'manual') list.sort((a, b) => (a.rank215 ?? 9999) - (b.rank215 ?? 9999));
    return list;
  }
  static picker(a, initial) {
    const select = $('tx-category'),
      type = $('tx-type');
    const bar = document.createElement('div');
    bar.className = 'pick215';
    bar.innerHTML =
      '<input type="search" class="apple-input" aria-label="Buscar categoría" placeholder="Buscar categoría…"><div></div>';
    select.closest('.grid').before(bar);
    const search = bar.firstChild;
    const ordered = Catalog.sorted(a.db);
    const cache = new Map();
    function refresh(current) {
      const list = ordered.filter((c) => c.type === type.value && (!c.off215 || c.id === initial));
      if (!cache.has(type.value))
        cache.set(type.value, [
          ...new Set(
            a.db.transactions
              .slice()
              .reverse()
              .filter((t) => t.type === type.value)
              .sort((a, b) => b.date.localeCompare(a.date))
              .map((t) => t.category),
          ),
        ]);
      const recent = cache.get(type.value);
      const matches = list.filter((c) =>
        Catalog.key(Catalog.label(a.db, c)).includes(Catalog.key(search.value)),
      );
      select.replaceChildren(
        new Option(matches.length ? 'Selecciona una categoría' : 'Sin coincidencias', ''),
      );
      for (const c of matches)
        select.add(new Option((c.star215 ? '★ ' : '') + Catalog.label(a.db, c), c.id));
      if (matches.some((c) => c.id === current)) select.value = current;
      const chips = bar.lastChild;
      chips.replaceChildren();
      const add = (c, mark) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = mark + c.name;
        b.onclick = () => {
          search.value = '';
          refresh(c.id);
          select.dispatchEvent(new Event('change', { bubbles: true }));
        };
        chips.append(b);
      };
      if (search.value) matches.slice(0, 5).forEach((c) => add(c, ''));
      else {
        matches.filter((c) => c.star215).forEach((c) => add(c, '★ '));
        recent
          .map((id) => matches.find((c) => c.id === id && !c.star215))
          .filter(Boolean)
          .slice(0, 3)
          .forEach((c) => add(c, '↻ '));
      }
    }
    search.oninput = () => refresh(select.value);
    type.addEventListener('change', () => {
      search.value = '';
      refresh('');
    });
    refresh(initial);
  }
  static missing(db, c) {
    if (c.type === 'reserve')
      return !db.plus.accounts.some((x) => x.id === c.id || this.key(x.name) === this.key(c.name));
    return !db.categories.some(
      (x) => x.id === c.id || (x.type === c.type && this.key(c.name) === this.key(x.name)),
    );
  }
  static importOptions(a) {
    const d = $('editor'),
      db = a.db;
    d.onclose = null;
    const available = this.items.filter((c) => this.missing(db, c));
    const groups = this.groups
      .map(([label, type]) => {
        const entries = available.filter((c) => c.type === type);
        if (!entries.length) return '';
        return (
          '<fieldset><legend>' +
          (type === 'reserve' ? 'Cuentas opcionales' : label) +
          '</legend>' +
          (type === 'reserve'
            ? '<p>Se crearán como cuentas independientes con saldo inicial de 0 €.</p>'
            : '') +
          entries
            .map(
              (c) =>
                '<label><input type="checkbox" value="' +
                c.id +
                '">' +
                icon(c.glyph) +
                c.name +
                '</label>',
            )
            .join('') +
          '</fieldset>'
        );
      })
      .join('');
    d.innerHTML =
      '<form id="import217"><header><h3>Importar predeterminadas</h3><p>' +
      (available.length
        ? 'Elige qué añadir. Se omiten las opciones que ya existen, incluidas las renombradas o desactivadas.'
        : 'Ya tienes todas las opciones del catálogo.') +
      '</p></header><div>' +
      groups +
      '</div><footer><button type="button" class="act">Cancelar</button><button type="submit" class="act primary" disabled>Añadir (0)</button></footer></form>';
    const form = $('import217'),
      submit = form.querySelector('[type=submit]');
    const picked = () => new Set([...form.querySelectorAll('input:checked')].map((e) => e.value));
    form.querySelector('[type=button]').onclick = () => d.close();
    form.onchange = () => {
      const count = picked().size;
      submit.disabled = !count;
      submit.textContent = 'Añadir (' + count + ')';
    };
    form.onsubmit = (e) => {
      e.preventDefault();
      if (!d.open || a.db !== db || a._locking || !a.isVaultUnlocked()) return;
      const ids = picked();
      if (!ids.size) return;
      for (const c of this.defaults()) if (ids.has(c.id) && this.missing(db, c)) db.categories.push(c);
      this.reserves(db, ids);
      d.close();
      a.commit();
    };
    d.showModal();
  }
  static controls(a, grid) {
    const panel = document.createElement('div');
    panel.id = 'tools215';
    panel.innerHTML =
      '<div><select aria-label="Ordenar categorías">' +
      [
        ['manual', 'Orden manual'],
        ['alpha', 'Alfabético'],
        ['usage', 'Más utilizadas'],
      ]
        .map(([id, label]) => opt(id, label, a.p.catalog215))
        .join('') +
      '</select><button class="act" type="button">Importar predeterminadas</button></div><p>★ marca favoritas. Las categorías desactivadas conservan su historial.</p><div><strong>Ahorro e inversión</strong><button class="act" id="accounts215">Ver cuentas</button></div><p>Entre cuentas propias usa una transferencia interna. Para pagos a otras personas usa Bizum y Transferencias.</p>';
    const filter = document.createElement('input');
    filter.type = 'search';
    filter.className = 'apple-input';
    filter.placeholder = 'Buscar entre mis categorías…';
    filter.setAttribute('aria-label', 'Buscar entre mis categorías');
    filter.oninput = () => {
      for (const card of grid.children)
        card.hidden = !this.key(card.querySelector('h4').textContent).includes(this.key(filter.value));
    };
    panel.append(filter);
    grid.before(panel);
    panel.querySelector('select').onchange = (e) => {
      a.p.catalog215 = e.target.value;
      a.commit();
    };
    panel.querySelector('button').onclick = () => this.importOptions(a);
    $('accounts215').onclick = () => a.switchTab('accounts');
  }
  static actions(a, c, card, list, i) {
    const row = document.createElement('div');
    row.className = 'actions215';
    function action(label, text, fn) {
      const b = document.createElement('button');
      b.type = 'button';
      b.title = label;
      b.setAttribute('aria-label', label + ' · ' + c.name);
      b.textContent = text;
      b.onclick = () => {
        fn();
        a.commit();
      };
      row.append(b);
    }
    action(
      c.star215 ? 'Quitar de favoritas' : 'Añadir a favoritas',
      c.star215 ? '★' : '☆',
      () => (c.star215 = !c.star215),
    );
    action(
      c.off215 ? 'Activar' : 'Desactivar',
      c.off215 ? 'Activar' : 'Desactivar',
      () => (c.off215 = !c.off215),
    );
    if ((a.p.catalog215 || 'manual') === 'manual')
      for (const [n, mark] of [
        [-1, '↑'],
        [1, '↓'],
      ])
        if (list[i + n])
          action(n < 0 ? 'Subir' : 'Bajar', mark, () => {
            list.splice(i, 1);
            list.splice(i + n, 0, c);
            list.forEach((v, j) => (v.rank215 = j));
          });
    if (c.off215) card.classList.add('off215');
    card.append(row);
  }
  static parent(a, c) {
    const box = $('cat-icon').parentElement;
    box.innerHTML =
      '<label for="glyph215">Icono</label><input id="cat-icon" type="hidden"><select class="apple-input" id="glyph215">' +
      opt('tag', 'Etiqueta', '') +
      this.items.map((x) => opt(x.glyph, x.name, '')).join('') +
      '</select>';
    $('glyph215').value = c?.glyph215 || this.items.find((x) => x.id === c?.id)?.glyph || 'tag';
    if (c?.icon) {
      const glyph = $('glyph215');
      glyph.prepend(new Option('Actual · ' + c.icon, 'keep', true, true));
      glyph.value = 'keep';
      $('cat-icon').value = c.icon;
    }
    const type = $('cat-type');
    const parent = document.createElement('select');
    parent.className = 'apple-input';
    parent.id = 'parent215';
    parent.setAttribute('aria-label', 'Categoría principal');
    const update = () => {
      parent.replaceChildren(new Option('Sin categoría principal', ''));
      for (const p of a.db.categories)
        if (!p.parent215 && p.id !== c?.id && p.type === type.value)
          parent.add(new Option(p.name, p.id, false, c?.parent215 === p.id));
    };
    update();
    type.onchange = update;
    if (c && a.db.categories.some((p) => p.parent215 === c.id)) parent.disabled = true;
    if (
      c &&
      (parent.disabled ||
        a.db.transactions.some((t) => t.category === c.id) ||
        a.db.loans.some((t) => t.category === c.id))
    )
      type.disabled = true;
    const label = document.createElement('label');
    label.textContent = 'Categoría principal';
    label.append(parent);
    $('cat-form').lastElementChild.before(label);
  }
}
