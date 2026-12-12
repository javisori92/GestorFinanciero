// PDF local en A4. El contenido se dibuja con las fuentes del navegador.
class ReportPDF {
  static save({ rows, current, previous, days, flows }) {
    const canvas = document.createElement('canvas');
    canvas.width = 1190;
    canvas.height = 1684;
    const ctx = canvas.getContext('2d');
    ctx.scale(2, 2);
    const images = [],
      blue = '#215ada',
      ink = '#15253d',
      grey = '#546780';
    const rect = (x, y, w, h, color) => {
      ctx.fillStyle = color;
      ctx.fillRect(x, y, w, h);
    };
    const label = (s, x, y, size = 10, color = ink, align = 'left', width = 500) => {
      ctx.fillStyle = color;
      ctx.textAlign = align;
      ctx.font = '500 ' + size + 'px sans-serif';
      ctx.fillText(String(s), x, y, width);
    };
    const page = () => {
      rect(0, 0, 595, 842, 'white');
      label('GESTOR FINANCIERO     /     INFORMES', 38, 42, 10, blue);
      label(keyLabel(current.key), 555, 42, 11, grey, 'right');
      label('Movimientos confirmados   ·   ' + today(), 38, 811, 9, grey);
      label(images.length + 1, 555, 811, 10, grey, 'right');
    };
    const finish = () =>
      images.push(
        Uint8Array.from(atob(canvas.toDataURL('image/jpeg', 0.94).split(',')[1]), (c) =>
          c.charCodeAt(0),
        ),
      );
    page();
    label('Comparación interanual', 38, 85, 22);
    label(
      'Cada mes y su equivalente del año anterior. El mes en curso se compara hasta el mismo día.',
      38,
      108,
      10,
      grey,
    );
    const peak = Math.max(1, ...rows.flat().map((r) => r.expense));
    ['Mes', 'Ingresos', 'Gastos', 'Balance', 'Gasto relativo'].forEach((v, i) =>
      label(v, [38, 198, 294, 391, 418][i], 148, 10, blue, i === 0 || i === 4 ? 'left' : 'right'),
    );
    rows.forEach((pair, i) =>
      pair.forEach((r, j) => {
        const y = 176 + i * 51 + j * 18;
        if (!j) rect(36, y - 14, 520, 18, '#eff5ff');
        label(keyLabel(r.key), 38, y);
        ['income', 'expense', 'net'].forEach((k, m) =>
          label(r.known ? amt(r[k]) : '—', [198, 294, 391][m], y, 10, j ? grey : ink, 'right', 90),
        );
        rect(418, y - 8, (135 * r.expense) / peak, 7, j ? '#8aaaf0' : blue);
      }),
    );
    finish();
    page();
    label('Gasto por día', 38, 83, 21);
    const peakDay = Math.max(1, ...days.map((d) => d.amount)),
      start = (new Date(days[0].date).getUTCDay() + 6) % 7;
    ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'].forEach((s, i) =>
      label(s, 41 + i * 74, 112, 10, grey),
    );
    days.forEach((d, i) => {
      if (d.date > today()) return;
      const x = 38 + ((start + i) % 7) * 74,
        y = 122 + Math.floor((start + i) / 7) * 44;
      rect(x, y, 71, 41, 'rgba(40,110,245,' + (0.05 + 0.38 * Math.sqrt(d.amount / peakDay)) + ')');
      label(i + 1, x + 5, y + 14, 9);
      label(amt(d.amount), x + 5, y + 32, 9, ink, 'left', 62);
    });
    let y = 425;
    label('Flujo de dinero', 38, y, 19);
    y += 31;
    for (const type of ['income', 'expense']) {
      if (y > 733) {
        finish();
        page();
        y = 88;
      }
      label(
        (type === 'income' ? 'Ingresos' : 'Gastos') + '   ·   ' + amt(current[type]),
        38,
        y,
        13,
        blue,
      );
      y += 24;
      for (const b of flows.filter((b) => b.type === type)) {
        if (y > 770) {
          finish();
          page();
          y = 88;
        }
        label(b.name, 38, y, 10, ink, 'left', 245);
        rect(
          295,
          y - 8,
          (141 * b.amount) / (current[type] || 1),
          8,
          type === 'income' ? '#059978' : blue,
        );
        label(amt(b.amount), 555, y, 10, ink, 'right', 110);
        y += 21;
      }
      y += 15;
    }
    if (y > 770) {
      finish();
      page();
      y = 88;
    }
    label('Balance del mes   ·   ' + amt(current.net), 38, y, 14);
    finish();
    const blob = this.encode(images);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'Informe-' + current.key + '.pdf';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  }
  static encode(images) {
    const chunks = [],
      offsets = [0];
    let size = 0;
    const write = (v) => {
      chunks.push(v);
      size += v.length;
    };
    const obj = (id, ...parts) => {
      offsets[id] = size;
      write(id + ' 0 obj\n');
      parts.forEach(write);
      write('\nendobj\n');
    };
    write('%PDF-1.4\n');
    obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
    obj(
      2,
      '<< /Type /Pages /Count ' +
        images.length +
        ' /Kids [' +
        images.map((_, i) => 3 + 3 * i + ' 0 R').join(' ') +
        '] >>',
    );
    images.forEach((data, i) => {
      const id = 3 + i * 3,
        draw = 'q 595 0 0 842 0 0 cm /I Do Q';
      obj(
        id,
        '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /I ' +
          (id + 1) +
          ' 0 R >> >> /Contents ' +
          (id + 2) +
          ' 0 R >>',
      );
      obj(
        id + 1,
        '<< /Type /XObject /Subtype /Image /Width 1190 /Height 1684 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' +
          data.length +
          ' >>\nstream\n',
        data,
        '\nendstream',
      );
      obj(id + 2, '<< /Length ' + draw.length + ' >>\nstream\n' + draw + '\nendstream');
    });
    const start = size;
    write('xref\n0 ' + offsets.length + '\n0000000000 65535 f \n');
    for (const n of offsets.slice(1)) write(String(n).padStart(10, '0') + ' 00000 n \n');
    write('trailer\n<< /Size ' + offsets.length + ' /Root 1 0 R >>\nstartxref\n' + start + '\n%%EOF');
    return new Blob(chunks, { type: 'application/pdf' });
  }
}
