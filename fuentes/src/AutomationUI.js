class AutomationUI {
  constructor(work) {
    this.work = work;
    this.a = work.a;
    this.dialog = work.dialog('Automatizaciones', `
      <div id="auto222">
        <nav aria-label="Automatizaciones">
          <button>Reglas</button><button>Reclasificar</button><button>Programar</button>
        </nav>
        <p id="status222" role="status"></p>
        <div id="panel222"></div>
      </div>`);
    this.panel = $('panel222');
    this.tabs = [...$('auto222').querySelectorAll('nav button')];
    this.tabs.forEach((b,i) => b.onclick = () => this.open(i));
    this.open(0);
  }
  open(i) {
    this.tabs.forEach((b,j) => b.setAttribute('aria-pressed', i === j));
    this.message('');
    this.dialog.scrollTop = 0;
    if (i === 0) this.rules();
    if (i === 1) this.review();
    if (i === 2) this.schedule();
  }
  message(text) {
    $('status222').textContent = text;
    if (text) $('status222').scrollIntoView({block:'nearest'});
  }
  name(id) {
    const cat = this.a.db.categories.find(c => c.id === id);
    return cat ? Catalog.label(this.a.db, cat) : 'Sin categoría';
  }
  targets() {
    return '<option value="">Elige una categoría</option>' + this.a.db.categories.filter(c => !c.off215)
      .map(c => opt(c.id, (c.type === 'expense' ? 'Gasto · ' : 'Ingreso · ') + this.name(c.id))).join('');
  }
  rules(edit = null) {
    this.panel.innerHTML = `
      <p>Se propone una categoría al añadir o importar movimientos. Gana el texto más largo. A igual longitud se priorizan la coincidencia exacta, el inicio del concepto y los filtros más específicos.</p>
      <form id="rule222">
        <label>Concepto<select id="mode222"><option value="contains">Contiene</option><option value="starts">Empieza por</option><option value="exact">Es igual a</option></select></label>
        <input aria-label="Texto del concepto" id="pattern25" required maxlength="70" placeholder="Ej. Supermercado">
        <label>Categoría<select id="target25" required>${this.targets()}</select></label>
        <label>Cuenta<select id="account222"><option value="">Todas las cuentas</option>${this.a.accountsSelect('')}</select></label>
        <div class="pair222">
          <label>Desde (€)<input id="min222" type="number" step=".01" min="0" placeholder="Sin mínimo"></label>
          <label>Hasta (€)<input id="max222" type="number" step=".01" min=".01" placeholder="Sin máximo"></label>
        </div>
        <button class="act primary" id="newRule25">${edit ? 'Guardar cambios' : 'Crear regla'}</button>
        ${edit ? '<button type="button" id="cancel222">Cancelar edición</button>' : ''}
      </form>
      <div id="list25"></div>`;
    if (edit) {
      $('pattern25').value = edit.text;
      $('target25').value = edit.target;
      $('mode222').value = edit.mode;
      $('account222').value = edit.account;
      if (edit.min) $('min222').value = edit.min / 100;
      if (edit.max) $('max222').value = edit.max / 100;
      $('cancel222').onclick = () => this.open(0);
      $('pattern25').focus();
    }
    const rules = this.a.p.rules;
    const save = (id, rule) => {
      if (rule) rules[id] = 'v222:' + JSON.stringify(rule);
      else delete rules[id];
      this.a.commit();
      this.open(0);
      this.message(rule ? 'Regla guardada. Usa Reclasificar para revisar movimientos anteriores.' : 'Regla eliminada.');
    };
    $('rule222').onsubmit = e => {
      e.preventDefault();
      const rule = { text: $('pattern25').value.trim(), target: $('target25').value,
        mode: $('mode222').value, account: $('account222').value, paused: edit?.paused || false,
        min: cents(+$('min222').value), max: cents(+$('max222').value) };
      if (!Automation.read('test','v222:' + JSON.stringify(rule)) || $('account222').selectedIndex < 0)
        return this.message('Revisa el concepto, la cuenta y los límites del importe.');
      const type = id => this.a.db.categories.find(c => c.id === id)?.type;
      for (const [id,value] of Object.entries(rules)) {
        const r = Automation.read(id,value);
        if (r && id !== edit?.id && r.key === Ledger.conceptKey(rule.text) && type(r.target) === type(rule.target) &&
            ['min','max','account','mode'].every(k => r[k] === rule[k]))
          return this.message('Ya existe una regla con esas condiciones. Puedes editarla.');
      }
      save(edit?.id || uid(), rule);
    };
    for (const [id,value] of Object.entries(rules)) {
      const r = Automation.read(id,value);
      const item = document.createElement('article');
      const label = { exact: 'Es igual a', starts: 'Empieza por', contains: 'Contiene' };
      if (r) {
        const account = this.a.p.accounts.find(a => a.id === r.account);
        const cat = this.a.db.categories.find(c => c.id === r.target);
        const inactive = !cat || cat.off215 || (r.account && !account);
        const info = [cat?.type === 'income' ? 'Ingreso' : 'Gasto', r.paused ? 'En pausa' : inactive ? 'No disponible' : 'Activa',
          r.account ? account?.name || 'Cuenta eliminada' : 'Todas las cuentas',
          r.min ? 'desde ' + amt(r.min) : '', r.max ? 'hasta ' + amt(r.max) : ''].filter(Boolean);
        item.innerHTML = '<strong>' + label[r.mode] + ' «' + esc(r.text) + '» → ' + esc(this.name(r.target)) +
          '</strong><p>' + esc(info.join(' · ')) + '</p>';
      } else item.textContent = 'Regla no reconocida';
      const action = (name, fn) => {
        const b = document.createElement('button');
        b.textContent = name;
        b.onclick = fn;
        item.append(b);
      };
      if (r) {
        action('Editar', () => { this.message(''); this.rules(r); this.dialog.scrollTop = 0; });
        action(r.paused ? 'Activar' : 'Pausar', () => save(id, {...r, paused: !r.paused}));
      }
      action('Quitar', () => { if (confirm('¿Eliminar esta regla? Los movimientos se conservarán.')) save(id, null); });
      $('list25').append(item);
    }
  }
  review() {
    const changes = Automation.changes(this.a);
    this.panel.innerHTML = `
      <p>Se revisa toda la bóveda, incluidos los movimientos programados. Se omiten los conciliados, préstamos, recurrentes y cargos de suscripciones vinculados.</p>
      <strong>${changes.length} cambios propuestos</strong>
      <div id="review222"></div>`;
    if (!changes.length) return;
    let page = 0;
    const selected = new Set();
    const draw = () => {
      const start = page * 50, rows = changes.slice(start, start + 50);
      $('review222').innerHTML = `
        <button id="all222">Seleccionar página</button><button id="none222">Quitar selección</button>
        <div id="rows222"></div>
        <div class="pair222"><button id="back222">Anterior</button><button id="next222">Siguiente</button></div>
        <button class="act primary" id="apply222"></button>`;
      const update = () => {
        $('apply222').disabled = !selected.size;
        $('apply222').textContent = 'Aplicar cambios (' + selected.size + ')';
      };
      for (const r of rows) {
        const label = document.createElement('label');
        label.innerHTML = '<input type="checkbox"> <b>' + esc(r.concept) + ' · ' + amt(cents(r.amount)) +
          '</b><p>' + dateLabel(r.date) + ' · ' + esc(this.a.p.accounts.find(a => a.id === r.account)?.name || '') +
          '</p><p>' + esc(this.name(r.before)) + ' → ' + esc(this.name(r.after)) + ' · Regla «' + esc(r.pattern) + '»</p>';
        const input = label.firstChild;
        input.checked = selected.has(r.id);
        input.onchange = () => { if (input.checked) selected.add(r.id); else selected.delete(r.id); update(); };
        $('rows222').append(label);
      }
      $('all222').onclick = () => { rows.forEach(r => selected.add(r.id)); draw(); };
      $('none222').onclick = () => { selected.clear(); draw(); };
      $('back222').disabled = !page;
      $('next222').disabled = start + 50 >= changes.length;
      const move = n => { page += n; draw(); this.dialog.scrollTop = 0; };
      $('back222').onclick = () => move(-1);
      $('next222').onclick = () => move(1);
      $('apply222').onclick = () => {
        if (!selected.size || !confirm('¿Cambiar la categoría de ' + selected.size + ' movimientos?')) return;
        if (JSON.stringify(changes) !== JSON.stringify(Automation.changes(this.a))) {
          this.open(1);
          return this.message('La lista ha cambiado. Revisa las propuestas de nuevo.');
        }
        const byId = new Map(this.a.db.transactions.map(t => [t.id,t]));
        for (const r of changes) if (selected.has(r.id)) byId.get(r.id).category = r.after;
        this.a.commit();
        this.dialog.close();
        this.a.showToast('Movimientos reclasificados · ' + selected.size);
      };
      update();
    };
    draw();
  }
  schedule() {
    this.panel.innerHTML = `
      <p>Crea movimientos locales con fechas concretas. No se envían órdenes al banco. Cada fecha se puede editar en Movimientos. Se omiten coincidencias de concepto, cuenta, tipo y fecha aunque cambie el importe.</p>
      <form id="series222">
        <label>Concepto<input id="concept222" maxlength="180" required></label>
        <label>Cuenta<select id="bank222">${this.a.accountsSelect()}</select></label>
        <label>Categoría y tipo<select id="category222" required>${this.targets()}</select></label>
        <div class="pair222">
          <label>Importe (€)<input id="amount222" type="number" step=".01" min=".01" required></label>
          <label>Primera fecha<input id="date222" type="date" min="${today()}" value="${today()}" required></label>
          <label>Frecuencia<select id="freq222"><option value="once">Una vez</option><option value="week">Semanal</option><option value="month">Mensual</option><option value="year">Anual</option></select></label>
          <label>N.º de fechas (1–36)<input id="count222" type="number" value="1" min="1" max="36" disabled required></label>
        </div>
        <label><input id="pending222" type="checkbox" checked> Dejar pendiente hasta que lo confirme</label>
        <p>Si desmarcas la casilla, contará en el saldo desde la fecha indicada.</p>
        <button id="preview222" class="act primary">Vista previa</button>
      </form>
      <div id="dates222"></div>`;
    $('freq222').onchange = () => {
      const once = $('freq222').value === 'once';
      $('count222').disabled = once;
      $('count222').value = once ? 1 : 3;
    };
    const reset = () => { $('dates222').replaceChildren(); this.message(''); };
    $('series222').oninput = $('series222').onchange = reset;
    const read = () => ({
      concept: $('concept222').value.trim(), amount: cents(+$('amount222').value), target: $('category222').value,
      account: $('bank222').value, start: $('date222').value, frequency: $('freq222').value,
      count: +$('count222').value, pending: $('pending222').checked,
    });
    $('series222').onsubmit = e => {
      e.preventDefault();
      reset();
      const input = read();
      let rows;
      try { rows = Automation.schedule(this.a, input); }
      catch (err) { return this.message(err.message); }
      const valid = rows.filter(t => !t.duplicate);
      const result = $('dates222');
      result.innerHTML = '<p>' + esc(input.concept) + ' · ' + esc(this.name(input.target)) + ' · ' +
        esc(this.a.p.accounts.find(a => a.id === input.account).name) + '</p><strong>' + valid.length + ' operaciones · ' + amt(input.amount * valid.length) +
        '</strong><p>' + (input.pending ? 'Pendientes de confirmación' : 'Confirmación automática en su fecha') +
        '</p>' + rows.map(t => '<p>' + dateLabel(t.date) + ' · ' +
        (t.duplicate ? 'Omitida por posible duplicado' : amt(input.amount)) + '</p>').join('');
      if (valid.length) {
        const b = document.createElement('button');
        b.id = 'create222';
        b.className = 'act primary';
        b.textContent = 'Crear movimientos (' + valid.length + ')';
        b.onclick = () => {
          try {
            if (JSON.stringify(input) !== JSON.stringify(read()) ||
                JSON.stringify(rows) !== JSON.stringify(Automation.schedule(this.a, input)))
              throw Error('Han cambiado las operaciones. Vuelve a revisar la vista previa.');
          } catch (err) { reset(); return this.message(err.message); }
          b.disabled = true;
          for (const {duplicate, ...t} of valid) {
            const id = 'tx_' + uid();
            this.a.db.transactions.push({...t,id});
            this.a.p.map[id] = input.account;
            this.a.p.pending[id] = input.pending;
          }
          this.a.commit();
          this.dialog.close();
          this.a.showToast('Movimientos creados · ' + valid.length);
        };
        result.append(b);
      }
      result.scrollIntoView({block:'nearest'});
    };
  }
}
