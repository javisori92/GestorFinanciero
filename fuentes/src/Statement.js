// Lectura local de tablas. Nunca se evalúan fórmulas ni se siguen enlaces del libro.
class Statement {
  static norm(s) {
    return String(s ?? '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
  }
  static fields = {
    date: [
      'fecha',
      'fecha operacion',
      'fecha de operacion',
      'fecha movimiento',
      'fecha contable',
      'fecha valor',
      'f operacion',
      'f valor',
      'date',
      'booking date',
      'transaction date',
    ],
    concept: [
      'concepto',
      'descripcion',
      'detalle',
      'movimiento',
      'descripcion movimiento',
      'concepto movimiento',
      'beneficiario',
      'comercio',
      'description',
      'details',
      'payee',
      'narrative',
    ],
    amount: [
      'importe',
      'importe eur',
      'importe euros',
      'importe movimiento',
      'cantidad',
      'valor',
      'amount',
      'amount eur',
    ],
    debit: ['cargo', 'cargos', 'debe', 'debito', 'gasto', 'gastos', 'salidas', 'debit', 'withdrawal'],
    credit: [
      'abono',
      'abonos',
      'haber',
      'credito',
      'ingreso',
      'ingresos',
      'entradas',
      'credit',
      'deposit',
    ],
    type: ['tipo', 'cargo abono', 'debe haber', 'type', 'signo'],
    category: ['categoria', 'category'],
    notes: ['notas', 'observaciones', 'notes', 'comentario', 'referencia'],
    currency: ['moneda', 'divisa', 'currency'],
  };
  static match(row) {
    const names = Array.from(row, (x) => this.norm(x));
    return Object.fromEntries(
      Object.entries(this.fields).map(([field, aliases]) => {
        const hit = aliases.map((name) => names.indexOf(name)).find((i) => i >= 0);
        return [field, hit ?? -1];
      }),
    );
  }
  static header(rows) {
    let score = 0,
      at = 0;
    rows.slice(0, 60).forEach((r, i) => {
      const m = this.match(r.cells),
        n =
          Object.values(m).filter((j) => j >= 0).length +
          (m.date >= 0 ? 2 : 0) +
          (m.concept >= 0 ? 2 : 0);
      if (n > score) {
        score = n;
        at = i;
      }
    });
    return { at, header: score >= 4 };
  }
  static csv(text, sep) {
    const rows = [];
    let cell = '',
      cells = [],
      quoted = false,
      line = 1,
      start = 1,
      count = 0;
    const field = () => {
      if (cells.length >= 128 || ++count > 350000) throw Error('Demasiadas columnas o celdas.');
      cells.push(cell.trim());
      cell = '';
    };
    const end = () => {
      field();
      if (cells.some(Boolean)) rows.push({ line: start, cells });
      cells = [];
      start = line + 1;
      if (rows.length > 10061)
        throw Error('Divide el extracto en archivos de hasta 10.000 movimientos.');
    };
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (c === '"' && (quoted || cell === '')) {
        if (quoted && text[i + 1] === '"') {
          cell += '"';
          i++;
        } else quoted = !quoted;
      } else if (!quoted && c === sep) field();
      else if (c === '\r' || c === '\n') {
        if (c === '\r' && text[i + 1] === '\n') i++;
        if (quoted) cell += '\n';
        else end();
        line++;
      } else cell += c;
    }
    if (quoted) throw Error('Hay comillas sin cerrar en el CSV.');
    if (cell || cells.length) end();
    return rows;
  }
  static delimited(bytes) {
    let text;
    if (bytes[0] === 255 && bytes[1] === 254) text = new TextDecoder('utf-16le').decode(bytes);
    else if (bytes[0] === 254 && bytes[1] === 255) text = new TextDecoder('utf-16be').decode(bytes);
    else
      try {
        text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
      } catch {
        text = new TextDecoder('windows-1252').decode(bytes);
      }
    if (text.includes('\0')) throw Error('Este archivo no parece un CSV.');
    const declared = text.match(/^sep=([,;\t|])\r?\n/i);
    if (declared) text = text.slice(declared[0].length);
    const options = [';', ',', '\t', '|'];
    let best = -1,
      sep = declared?.[1] || ';';
    if (!declared)
      for (const d of options) {
        try {
          const sample = this.csv(text.split(/\r?\n/, 50).join('\n'), d);
          const freq = new Map();
          for (const { cells } of sample)
            if (cells.length >= 3) freq.set(cells.length, (freq.get(cells.length) || 0) + 1);
          const score = Math.max(0, ...freq.values()) + (this.header(sample).header ? 100 : 0);
          if (score > best) {
            best = score;
            sep = d;
          }
        } catch {}
      }
    return { sep, rows: async (d) => this.csv(text, d) };
  }
  static date(raw, order, epoch) {
    const s = String(raw ?? '').trim();
    if (epoch !== undefined && /^\d{1,5}(?:\.\d+)?$/.test(s)) {
      let days = Math.floor(Number(s));
      if (!epoch && days < 1) throw Error('Fecha de Excel no válida');
      if (!epoch && days === 60) throw Error('Fecha de Excel inexistente');
      return new Date(
        (epoch ? Date.UTC(1904, 0, 1) : Date.UTC(1899, 11, 31)) +
          (days - (!epoch && days > 60 ? 1 : 0)) * 86400000,
      )
        .toISOString()
        .slice(0, 10);
    }
    const m = s.match(
      /^(\d{1,4})[./-](\d{1,2})[./-](\d{1,4})(?:[ T]\d{1,2}:\d\d(?::\d\d(?:\.\d+)?)?Z?)?$/,
    );
    if (!m) throw Error('Fecha no reconocida');
    let [y, mo, d] =
      m[1].length === 4 ? m.slice(1) : [m[3], m[order === 'dm' ? 2 : 1], m[order === 'dm' ? 1 : 2]];
    if (y.length === 2) y = (+y >= 70 ? '19' : '20') + y;
    const date = y + '-' + mo.padStart(2, '0') + '-' + d.padStart(2, '0');
    if (!isValidISODate(date) || +y < 1900 || +y > 2200) throw Error('Fecha no válida');
    return date;
  }
  static amount(raw, decimal = 'auto') {
    if (typeof raw === 'number') {
      if (!Number.isFinite(raw) || Math.abs(raw) > 1e12 || Math.abs(raw - Money.round(raw)) > 1e-7)
        throw Error('Importe con más de dos decimales');
      return cents(raw);
    }
    let s = String(raw ?? '')
      .trim()
      .replace(/^(?:EUR|€)\s*|\s*(?:EUR|€)$/gi, '')
      .trim()
      .replace(/−/g, '-');
    if (/^\(.*\)$/.test(s)) s = '-' + s.slice(1, -1);
    if (s.endsWith('-')) s = '-' + s.slice(0, -1);
    const sign = s.startsWith('-') ? -1 : 1;
    s = s.replace(/^[+-]\s*/, '').replace(/^(?:EUR|€)\s*/i, '');
    if (/^\d{1,3}([ \u00a0\u202f]\d{3})+([.,]\d{1,2})?$/.test(s)) s = s.replace(/\s/g, '');
    if (!/^\d[\d.,]*$/.test(s)) throw Error('Importe no válido');
    if (decimal === 'auto') {
      if (/^\d+[.,]\d{3}$/.test(s)) throw Error('Separador ambiguo. Indica el decimal');
      decimal = s.lastIndexOf(',') > s.lastIndexOf('.') ? ',' : '.';
    }
    const [whole, fraction = '', ...rest] = s.split(decimal);
    if (
      rest.length ||
      fraction.length > 2 ||
      s.endsWith(decimal) ||
      !(
        /^\d+$/.test(whole) ||
        (decimal === ',' ? /^\d{1,3}(\.\d{3})+$/ : /^\d{1,3}(,\d{3})+$/).test(whole)
      )
    )
      throw Error('Revisa el formato decimal');
    const value = Number(whole.replace(/[.,]/g, '') + fraction.padEnd(2, '0'));
    if (!Number.isSafeInteger(value) || value > 1e14) throw Error('Importe fuera de rango');
    return sign * value;
  }
  static parse(row, map, config) {
    const get = (k) => row.cells[map[k]] ?? '';
    if (Object.values(map).some((i) => i >= 0 && row.blocked?.has(i)))
      throw Error('Celda con fórmula o error. Pega valores en Excel');
    const curr = String(get('currency')).trim().toUpperCase();
    if (curr && !['EUR', '€', 'EUROS', 'EURO'].includes(curr)) throw Error('Divisa distinta del euro');
    const date = this.date(get('date'), config.order, config.epoch),
      concept = String(get('concept')).trim().replace(/\s+/g, ' '),
      notes = String(get('notes')).trim();
    if (!concept || concept.length > 180 || notes.length > 1000) throw Error('Revisa concepto o notas');
    const read = (k) => this.amount(get(k), config.decimal);
    let n;
    if (config.mode === 'split') {
      const debit = get('debit') === '' ? 0 : read('debit'),
        credit = get('credit') === '' ? 0 : read('credit');
      if ((debit && credit) || credit < 0) throw Error('Revisa cargo y abono');
      n = credit || -Math.abs(debit);
    } else {
      n = read('amount');
      if (config.mode === 'reverse') n = -n;
      if (map.type >= 0) {
        const t = this.norm(get('type'));
        if (['gasto', 'expense', 'cargo', 'debe', 'debito', 'debit', 'd', 'salida'].includes(t))
          n = -Math.abs(n);
        else if (
          ['ingreso', 'income', 'abono', 'haber', 'credito', 'credit', 'h', 'entrada'].includes(t) &&
          n >= 0
        )
          n = Math.abs(n);
        else throw Error('Tipo desconocido o signo incompatible');
      }
    }
    if (!Number.isSafeInteger(n) || !n) throw Error('Importe cero o no válido');
    return {
      concept,
      date,
      amount: Math.abs(n) / 100,
      type: n > 0 ? 'income' : 'expense',
      notes,
      recurrence: 'none',
      sourceCategory: this.norm(get('category')),
    };
  }
  static async open(file) {
    if (!file?.size || file.size > 8000000)
      throw Error('Elige un archivo de hasta 8 MB que contenga movimientos.');
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (/\.xlsx$/i.test(file.name)) return this.excel(bytes);
    if (!/\.(csv|tsv|txt)$/i.test(file.name)) throw Error('Guarda el extracto como CSV o Excel .xlsx.');
    return this.delimited(bytes);
  }
  static crcTable = Uint32Array.from({ length: 256 }, (_, c) => {
    for (let i = 0; i < 8; i++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
    return c;
  });
  static async excel(bytes) {
    const view = new DataView(bytes.buffer),
      u16 = (n) => view.getUint16(n, true),
      u32 = (n) => view.getUint32(n, true);
    const utf = new TextDecoder('utf-8', { fatal: true }),
      entries = new Map();
    let pos = bytes.length - 22;
    while (pos >= 0 && pos > bytes.length - 65558 && u32(pos) !== 0x06054b50) pos--;
    if (pos < 0 || u32(pos) !== 0x06054b50 || u16(pos + 10) > 3000)
      throw Error('Libro no válido o protegido. Usa una copia .xlsx sin contraseña.');
    let at = u32(pos + 16);
    for (let i = 0; i < u16(pos + 10); i++) {
      if (u32(at) !== 0x02014b50) throw Error('Estructura de Excel no válida.');
      const len = u16(at + 28),
        name = utf.decode(bytes.subarray(at + 46, at + 46 + len));
      entries.set(name, {
        crc: u32(at + 16),
        mode: u16(at + 10),
        size: u32(at + 24),
        packed: u32(at + 20),
        start: u32(at + 42),
        flags: u16(at + 8),
      });
      at += 46 + len + u16(at + 30) + u16(at + 32);
    }
    const xml = async (name) => {
      const info = entries.get(name);
      if (!info || info.flags & 1 || ![0, 8].includes(info.mode) || info.size > 12000000)
        throw Error('Hoja incompatible, cifrada o demasiado grande.');
      const { start, size, packed } = info,
        offset = start + 30 + u16(start + 26) + u16(start + 28);
      if (offset + packed > bytes.length || u32(start) !== 0x04034b50) throw Error('Libro incompleto.');
      let buf = bytes.subarray(offset, offset + packed);
      if (info.mode === 8) {
        if (typeof DecompressionStream === 'undefined') throw Error('Este navegador necesita un CSV.');
        const reader = new Blob([buf])
          .stream()
          .pipeThrough(new DecompressionStream('deflate-raw'))
          .getReader();
        buf = new Uint8Array(size);
        let n = 0;
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (n + value.length > size) {
            await reader.cancel();
            throw Error('Tamaño de hoja no válido.');
          }
          buf.set(value, n);
          n += value.length;
        }
        if (n !== size) throw Error('Hoja incompleta.');
      }
      // Verifica también el CRC del contenido sin comprimir antes de leer las celdas.
      let crc = 0xffffffff;
      for (const x of buf) crc = (crc >>> 8) ^ Statement.crcTable[(crc ^ x) & 255];
      if ((crc ^ 0xffffffff) >>> 0 !== info.crc) throw Error('El libro contiene datos dañados.');
      const text = utf.decode(buf);
      if (/<!DOCTYPE|<!ENTITY/i.test(text)) throw Error('Formato XML no admitido.');
      const doc = new DOMParser().parseFromString(text, 'application/xml');
      if (doc.querySelector('parsererror')) throw Error('No se puede leer esta hoja.');
      return doc;
    };
    const nodes = (el, tag) => Array.from(el.getElementsByTagNameNS('*', tag));
    const wb = await xml('xl/workbook.xml'),
      rels = await xml('xl/_rels/workbook.xml.rels');
    const epoch = ['1', 'true'].includes(nodes(wb, 'workbookPr')[0]?.getAttribute('date1904'));
    const targets = new Map(
      nodes(rels, 'Relationship')
        .filter((x) => !x.hasAttribute('TargetMode') || x.getAttribute('TargetMode') === 'Internal')
        .map((x) => [x.getAttribute('Id'), x.getAttribute('Target')]),
    );
    const sheets = nodes(wb, 'sheet')
      .map((x) => ({
        name: x.getAttribute('name'),
        path: targets.get(
          x.getAttribute('r:id') || Array.from(x.attributes).find((a) => a.localName === 'id')?.value,
        ),
      }))
      .filter((x) => x.path && /worksheets\//.test(x.path));
    if (!sheets.length) throw Error('No se han encontrado hojas de datos.');
    const strings = entries.has('xl/sharedStrings.xml')
      ? nodes(await xml('xl/sharedStrings.xml'), 'si').map((x) =>
          nodes(x, 't')
            .map((t) => t.textContent)
            .join(''),
        )
      : [];
    return {
      epoch,
      sheets,
      rows: async (index) => {
        const name = sheets[index].path,
          doc = await xml(name.startsWith('/') ? name.slice(1) : 'xl/' + name);
        let volume = 0;
        const rows = [];
        for (const r of nodes(doc, 'row')) {
          const cells = [],
            blocked = new Set();
          for (const c of nodes(r, 'c')) {
            const ref = c.getAttribute('r')?.match(/^[A-Z]+/)?.[0];
            const i = ref
              ? [...ref].reduce((n, x) => n * 26 + x.charCodeAt(0) - 64, 0) - 1
              : cells.length;
            const t = c.getAttribute('t'),
              v = nodes(c, 'v')[0]?.textContent ?? '';
            if (!v && t !== 'inlineStr' && !nodes(c, 'f').length) continue;
            if (i >= 128) throw Error('La hoja supera las 128 columnas.');
            if (nodes(c, 'f').length || t === 'e') blocked.add(i);
            cells[i] =
              t === 's'
                ? (strings[+v] ?? '')
                : t === 'inlineStr'
                  ? nodes(c, 't')
                      .map((x) => x.textContent)
                      .join('')
                  : (!t || t === 'n') && v !== ''
                    ? Number(v)
                    : v;
            volume += String(cells[i]).length;
            if (volume > 16000000) throw Error('Demasiado texto en esta hoja.');
          }
          if (cells.length)
            rows.push({ cells, blocked, line: Number(r.getAttribute('r')) || rows.length + 1 });
          if (rows.length > 10061)
            throw Error('Divide la hoja en extractos de hasta 10.000 movimientos.');
        }
        return rows;
      },
    };
  }
}
