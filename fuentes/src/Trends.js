// Las series se expresan en euros o en puntos porcentuales.
class Trends {
  static mean(data, mask, width) {
    const vals = data.map((v, i) => (mask[i] && Number.isFinite(v) ? v : null));
    if (!width) {
      const good = vals.filter((v) => v !== null);
      const avg = good.length
        ? Money.divide(
            good.reduce((a, b) => a.plus(b), new D(0)),
            good.length,
          )
        : null;
      return vals.map(() => avg);
    }
    return vals.map((v, i) => {
      if (v === null || i + 1 < width) return null;
      const part = vals.slice(i - width + 1, i + 1);
      return part.includes(null)
        ? null
        : Money.divide(
            part.reduce((a, b) => a.plus(b), new D(0)),
            width,
          );
    });
  }
  // La ventana móvil puede comenzar antes del primer punto visible.
  static reference(id, spec, i, mask, width) {
    const data = spec.series[i][1];
    if (!width || id === 'netWorth') return this.mean(data, mask, width);
    const before = Array.from({ length: width - 1 }, (_, j) => shift(spec.keys[0], j - width + 1));
    const valid = app.validMonths(before),
      totals = app.ledgerEngine.index().totals;
    const prev = before.map((k) => {
      const { i: inc = 0, e: out = 0 } = totals.get(k) || {};
      if (spec.previous) return spec.previous(k);
      if (spec.percent) return inc > 0 ? ((inc - out) * 100) / inc : null;
      return (i === 0 ? inc : i === 1 ? out : inc - out) / 100;
    });
    if (id === 'analysisCumulative') {
      let balance = data[0];
      for (let j = before.length - 1; j >= 0; j--) {
        const row = totals.get(j === before.length - 1 ? spec.keys[0] : before[j + 1]);
        balance = Money.add(balance, ((row?.e || 0) - (row?.i || 0)) / 100);
        prev[j] = balance;
      }
    }
    return this.mean([...prev, ...data], [...valid, ...mask], width).slice(before.length);
  }
  static palette() {
    return document.documentElement.classList.contains('dark')
      ? ['#46d8a6', '#ff827a', '#78b2ff', '#cd9bfa']
      : ['#008566', '#dc5048', '#2165db', '#8451cc'];
  }
  static flows(keys, incomes, expenses, balance = false, mask) {
    const series = [
      ['Ingresos', incomes],
      ['Gastos', expenses],
    ];
    if (balance)
      series.push(['Balance', incomes.map((v, i) => (v === null ? null : Money.add(v, -expenses[i])))]);
    return { keys, series, mask };
  }
  static mount(id, canvas, spec) {
    const wrap = canvas.parentElement;
    let root = wrap.parentElement;
    if (!root.classList.contains('gf-trend')) {
      root = document.createElement('div');
      root.className = 'gf-trend';
      wrap.before(root);
      root.append(wrap);
      wrap.classList.add('graph-frame');
      root.insertAdjacentHTML('afterbegin', '<div class="trend-tools"></div>');
      root.insertAdjacentHTML(
        'beforeend',
        '<div class="trend-legend"></div><small class="trend-note"></small>',
      );
    }
    root.hidden = false;
    const { keys, series, percent } = spec,
      now = today().slice(0, 7);
    const mask = spec.mask || keys.map((k) => k < now);
    const colors = this.palette();
    const pref = 'gf.plot.' + id;
    let prefs = {};
    try {
      prefs = JSON.parse(safeStorageGet(pref) || '{}') || {};
    } catch {}
    let mode = ['line', 'bar', 'area'].includes(prefs.mode) ? prefs.mode : 'line';
    let mean = ['none', 'period', '3', '6', '12'].includes(prefs.mean) ? prefs.mean : 'period';
    let hidden = Array.isArray(prefs.hidden)
      ? prefs.hidden.filter((i) => Number.isInteger(i) && i >= 0 && i < series.length)
      : [];
    if (hidden.length >= series.length) hidden = [];
    const tools = root.querySelector('.trend-tools'),
      legend = root.querySelector('.trend-legend'),
      note = root.querySelector('.trend-note');
    const title = spec.title || series.map((s) => s[0]).join(' · ');
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', title);
    tools.innerHTML =
      '<div class="modes" role="group" aria-label="Tipo de gráfico">' +
      [
        ['line', 'Líneas', 'chart-line'],
        ['bar', 'Barras', 'chart-column'],
        ['area', 'Área', 'chart-area'],
      ]
        .map(
          ([key, name, i]) =>
            '<button type="button" data-mode="' +
            key +
            '" title="' +
            name +
            '" aria-label="' +
            name +
            '">' +
            icon(i) +
            '</button>',
        )
        .join('') +
      '</div><select aria-label="Media del gráfico"><option value="none">Sin media</option><option value="period">Media del periodo</option>' +
      [3, 6, 12].map((n) => '<option value="' + n + '">Móvil · ' + n + ' meses</option>').join('') +
      '</select><button type="button" class="expand" title="Ampliar gráfico" aria-label="Ampliar gráfico">' +
      icon('expand') +
      '</button>';
    const select = tools.querySelector('select');
    select.value = mean;
    const label = (v) =>
      percent ? v.toLocaleString('es-ES', { maximumFractionDigits: 2 }) + ' %' : app.formatCurrency(v);
    const theme = app.getChartTheme();
    const redraw = (save = false) => {
      if (save) safeStorageSet(pref, JSON.stringify({ mode, mean, hidden }));
      tools
        .querySelectorAll('[data-mode]')
        .forEach((b) => b.setAttribute('aria-pressed', String(mode === b.dataset.mode)));
      const datasets = [],
        tags = [],
        rolling = Number(mean) || 0;
      let hasMean = false;
      legend.replaceChildren();
      series.forEach(([name, data, index], i) => {
        const color = colors[index ?? i],
          off = hidden.includes(i);
        const b = document.createElement('button');
        b.type = 'button';
        b.style.setProperty('--series', color);
        b.setAttribute('aria-pressed', String(!off));
        b.textContent = name;
        legend.append(b);
        if (series.length === 1) b.disabled = true;
        else
          b.onclick = () => {
            if (off) hidden = hidden.filter((x) => x !== i);
            else if (hidden.length < series.length - 1) hidden.push(i);
            else return;
            redraw(true);
            legend.children[i].focus({ preventScroll: true });
          };
        if (off) return;
        const bars = mode === 'bar';
        datasets.push({
          label: name,
          data,
          type: bars ? 'bar' : 'line',
          borderColor: color,
          backgroundColor: bars
            ? keys.map((k) => color + (k === now ? '77' : 'da'))
            : mode === 'area'
              ? ({ chart }) => {
                  const g = chart.ctx.createLinearGradient(0, 0, 0, chart.height || 240);
                  g.addColorStop(0, color + '59');
                  g.addColorStop(1, color + '04');
                  return g;
                }
              : color,
          fill: mode === 'area' ? 'origin' : false,
          order: 3,
          borderWidth: bars ? 0 : 2.4,
          borderRadius: 5,
          maxBarThickness: 34,
          pointBackgroundColor: color,
          pointRadius: (c) => (keys[c.dataIndex] === now ? 4 : keys.length > 24 ? 1 : 2.8),
          pointHoverRadius: 5,
          tension: 0.23,
          cubicInterpolationMode: 'monotone',
        });
        if (mean === 'none') return;
        const line = Trends.reference(id, spec, i, mask, rolling);
        const last = line.findLastIndex((v) => v !== null);
        if (last < 0) return;
        hasMean = true;
        const text = label(line[last]);
        b.textContent += ' · ' + text;
        b.title =
          (rolling ? 'Última media móvil · ' + keyLabel(keys[last]) : 'Media del periodo') +
          ' · ' +
          text;
        datasets.push({
          type: 'line',
          label: (rolling ? 'Móvil ' + rolling + ' m · ' : 'Media · ') + name,
          data: line,
          borderColor: color,
          backgroundColor: color,
          borderDash: [5, 5],
          borderWidth: 1.6,
          pointRadius: rolling ? 2 : 0,
          order: 1,
          fill: false,
          ref: true,
        });
        if (!rolling) tags.push({ value: line[last], text, color });
      });
      if (percent)
        datasets.push({
          type: 'line',
          label: 'Meta 20 %',
          data: keys.map(() => 20),
          pointRadius: 0,
          borderDash: [2, 4],
          borderWidth: 1,
          borderColor: theme.muted,
          fill: false,
          ref: true,
        });
      const notes = [];
      if (mean !== 'none')
        notes.push(
          hasMean
            ? rolling
              ? 'Última media móvil de ' +
                rolling +
                ' meses consecutivos. Puede incluir meses anteriores a la vista.'
              : 'Media del periodo en línea discontinua.'
            : rolling
              ? 'Se necesitan ' + rolling + ' meses consecutivos válidos.'
              : 'Sin meses válidos para la media.',
        );
      if (keys.includes(now))
        notes.push(
          'Mes en curso marcado con *' +
            (mean !== 'none' && !mask[keys.indexOf(now)] ? ', fuera de la media.' : '.'),
        );
      if (!datasets.some((s) => !s.ref && s.data.some(Number.isFinite)))
        notes.push('Sin datos para mostrar.');
      if (percent) notes.push('Meta del 20 % en gris. Se omiten meses sin ingresos.');
      note.textContent = notes.join(' ');
      let detail = root.querySelector('.data212');
      if (!detail) {
        detail = document.createElement('details');
        detail.className = 'data212';
        detail.innerHTML = '<summary>Ver cifras por mes</summary><div></div>';
        root.append(detail);
      }
      const showData = () => {
        const list = detail.lastElementChild;
        if (!detail.open) {
          list.replaceChildren();
          return;
        }
        list.innerHTML = keys
          .map(
            (k, j) =>
              '<div><b>' +
              esc(keyLabel(k)) +
              '</b>' +
              series
                .map(([name, data], i) =>
                  hidden.includes(i)
                    ? ''
                    : '<span>' +
                      esc(name) +
                      ' <strong>' +
                      (Number.isFinite(data[j]) ? esc(label(data[j])) : '—') +
                      '</strong></span>',
                )
                .join('') +
              '</div>',
          )
          .reverse()
          .join('');
      };
      detail.ontoggle = showData;
      showData();
      const room = () =>
        wrap.clientWidth >= 460 && tags.length
          ? Math.min(142, Math.max(...tags.map((t) => t.text.length)) * 7 + 10)
          : 0;
      const plugin = {
        id: 'referenceValues',
        afterDraw(chart) {
          const {
            ctx,
            chartArea: a,
            scales: { y },
          } = chart;
          if (!a || !room() || chart.width - a.right < 50) return;
          ctx.save();
          ctx.font = '600 11px system-ui';
          ctx.textBaseline = 'middle';
          let bottom = a.bottom;
          tags
            .sort((u, v) => u.value - v.value)
            .forEach((t, i) => {
              const pos = Math.max(
                a.top + 16 * (tags.length - 1 - i),
                Math.min(y.getPixelForValue(t.value), bottom),
              );
              ctx.fillStyle = t.color;
              ctx.fillText(t.text, a.right + 6, pos, chart.width - a.right - 7);
              bottom = pos - 16;
            });
          ctx.restore();
        },
      };
      app.charts[id]?.destroy();
      app.charts[id] = new Chart(canvas, {
        type: mode === 'bar' ? 'bar' : 'line',
        plugins: [plugin],
        data: {
          labels: keys.map(
            (k) => keyLabel(k).slice(0, 3) + ' ' + k.slice(2, 4) + (k === now ? ' *' : ''),
          ),
          datasets,
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          animation:
            matchMedia('(prefers-reduced-motion: reduce)').matches || keys.length > 100
              ? false
              : { duration: 260 },
          layout: { padding: { right: room(), top: 8 } },
          onResize: (c, s) => {
            c.options.layout.padding.right = s.width >= 460 ? room() : 0;
            c.options.scales.x.ticks.maxTicksLimit = Math.max(3, Math.min(9, Math.floor(s.width / 82)));
          },
          interaction: { mode: 'index', intersect: false },
          plugins: {
            legend: { display: false },
            tooltip: { callbacks: { label: (c) => c.dataset.label + ' · ' + label(c.parsed.y) } },
          },
          scales: {
            x: {
              grid: { display: false },
              border: { display: false },
              ticks: { color: theme.muted, maxTicksLimit: 9, maxRotation: 0, font: { size: 10 } },
            },
            y: {
              beginAtZero: true,
              grid: { color: theme.grid },
              border: { display: false },
              ticks: {
                maxTicksLimit: 6,
                font: { size: 10 },
                color: theme.muted,
                callback: (v) =>
                  v.toLocaleString('es-ES', { notation: 'compact' }) + (percent ? ' %' : ' €'),
              },
            },
          },
        },
      });
    };
    tools.querySelectorAll('[data-mode]').forEach(
      (b) =>
        (b.onclick = () => {
          mode = b.dataset.mode;
          redraw(true);
        }),
    );
    select.onchange = () => {
      mean = select.value;
      redraw(true);
    };
    tools.querySelector('.expand').onclick = () => Trends.zoom(root, title, id);
    redraw();
  }
  static distribution(id, canvas) {
    const frame = canvas.parentElement;
    if (frame.parentElement.classList.contains('distribution')) return;
    const root = document.createElement('div');
    root.className = 'gf-trend distribution';
    frame.before(root);
    root.innerHTML =
      '<div class="trend-tools"><button type="button" class="expand" title="Ampliar gráfico" aria-label="Ampliar gráfico">' +
      icon('expand') +
      '</button></div>';
    root.append(frame);
    frame.classList.add('graph-frame');
    root.querySelector('button').onclick = () => Trends.zoom(root, 'Gastos por categoría', id);
  }
  static zoom(root, title, id) {
    const dialog = document.createElement('dialog'),
      marker = document.createComment('vista');
    dialog.className = 'graph-dialog';
    dialog.innerHTML =
      '<header><strong></strong><button type="button" aria-label="Cerrar gráfico">' +
      icon('xmark') +
      '</button></header>';
    dialog.querySelector('strong').textContent = title;
    document.body.append(dialog);
    root.before(marker);
    dialog.append(root);
    const owner = app;
    const close = () => {
      if (!dialog.isConnected) return;
      owner.events.signal.removeEventListener('abort', close);
      marker.replaceWith(root);
      dialog.remove();
      owner.charts[id]?.resize();
    };
    dialog.querySelector('button').onclick = () => dialog.close();
    dialog.onclose = close;
    owner.events.signal.addEventListener('abort', close, { once: true });
    dialog.showModal();
    owner.charts[id]?.resize();
  }
}
