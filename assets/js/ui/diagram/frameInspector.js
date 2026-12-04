/* frameInspector — the real 158-byte frame of GaindéSat-1A received on 23/08/2025 (SatNOGS observation 12246473).
 * Point at a byte: its hexadecimal, its 8 bits, its decimal value, and the field it belongs to.
 * Engine: GLBeacon (header regions, field table, values), data GL_BEACON (mission_data.js).
 * params: { vue: 'hex' | 'bits', index: 39 }
 * state:  { index, byte, region, field, value, char }
 */
(function (D) {
  'use strict';
  const REGION = { dest: 'Adresse du destinataire', src: 'Adresse de l’émetteur (indicatif)', ctrl: 'Contrôle et protocole', info: 'Champ d’information' };
  D.register('frameInspector', (ctx, p) => {
    const B = window.GLBeacon, F = window.GL_BEACON;
    const bytes = B.parseHex(F.hex);
    const COLS = 16, CW = 40, CH = 26, X0 = 50, Y0 = 30;
    const rows = Math.ceil(bytes.length / COLS);
    const W = X0 + COLS * CW + 20, H = Y0 + rows * CH + 150;
    const svg = ctx.svgBox(W, H, `La trame réelle de ${bytes.length} octets reçue de GaindéSat-1A, octet par octet.`);
    const cells = bytes.map((b, i) => {
      const x = X0 + (i % COLS) * CW, y = Y0 + Math.floor(i / COLS) * CH;
      const g = D.h('g', { class: 'dg-byte', 'data-region': B.region(i), 'data-i': i }, svg);
      D.h('rect', { x: x + 1, y: y + 1, width: CW - 2, height: CH - 2, rx: 2 }, g);
      D.h('text', { x: x + CW / 2, y: y + 17, 'text-anchor': 'middle', class: 'dg-byte-t' }, g, B.hex2 ? B.hex2(b) : b.toString(16).padStart(2, '0'));
      g.addEventListener('pointerenter', () => pick(i));
      g.addEventListener('click', () => pick(i));
      return g;
    });
    for (let r = 0; r < rows; r++) D.h('text', { x: X0 - 8, y: Y0 + r * CH + 17, class: 'dg-label-mono', 'text-anchor': 'end' }, svg, String(r * COLS));
    const bitsG = D.h('g', { transform: `translate(${X0},${Y0 + rows * CH + 30})` }, svg);
    let index = p.index == null ? 39 : p.index;
    const sl = D.slider(ctx.controls, { label: 'Octet n°', min: 0, max: bytes.length - 1, step: 1, value: index, digits: 0 });
    sl.on(x => { index = x; draw(); });
    function pick(i) { index = i; sl.set(i, true); draw(); }
    function fieldOf(i) { return B.fieldAt(i); }
    function state() {
      const f = fieldOf(index), b = bytes[index];
      return { index, byte: b, region: B.region(index), field: f ? f.label : null, key: f ? f.key : null, value: f ? B.value(bytes, f) : null, unit: f ? f.unit : '', char: B.ascii(b) };
    }
    function draw() {
      const s = state();
      cells.forEach((c, i) => { c.classList.toggle('is-current', i === index); const f = fieldOf(i); c.classList.toggle('is-field', !!f && !!s.key && f.key === s.key); });
      while (bitsG.firstChild) bitsG.firstChild.remove();
      B.bits(s.byte).forEach((q, k) => {
        const x = k * 70;
        D.h('rect', { x, y: 0, width: 60, height: 34, rx: 3, class: q.bit ? 'dg-bit-on' : 'dg-bit-off' }, bitsG);
        D.h('text', { x: x + 30, y: 23, 'text-anchor': 'middle', class: 'dg-bit-t' }, bitsG, String(q.bit));
        D.h('text', { x: x + 30, y: 54, 'text-anchor': 'middle', class: 'dg-label-mono' }, bitsG, String(q.weight));
      });
      D.h('text', { x: 0, y: 84, class: 'dg-caption' }, bitsG, 'Poids de chaque bit : la valeur de l’octet est la somme des poids des bits à 1.');
      const hex = (s.byte < 16 ? '0' : '') + s.byte.toString(16).toUpperCase();
      let html = `<span>Octet ${index} : 0x${hex} = ${s.byte}${s.char ? ' = « ' + D.esc(s.char) + ' » en ASCII' : ''}</span><span>${REGION[s.region]}</span>`;
      if (s.field) {
        const v = s.unit === 'mV' ? D.val(s.value / 1000, 2, 'V', 'GLBeacon.value', ['GL_BEACON', s.key], { note: 'octet × 20 mV (format de trame de GaindéSat-1A)' }) : D.val(s.value, 0, s.unit, 'GLBeacon.value', ['GL_BEACON', s.key]);
        html += `<span>Champ : ${D.esc(s.field)} = ${v}</span>`;
      }
      ctx.readoutHtml(html);
      ctx.emit(s);
    }
    draw();
    return { state, set(q) { if (q.index != null) pick(q.index); }, reveal() { const t = B.findText ? B.findText(bytes, 'GAINDE') : -1; return D.tween(index, t >= 0 ? t : 7, 900, x => pick(Math.round(x))); } };
  });
})(window.GLDiagram);
