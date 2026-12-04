/* gnomon — a stick planted in the schoolyard and its shadow at solar noon; pull the date along the year.
 * Engine: GLSky (declination of the Sun, noon elevation, noon shadow, zenith days). Side view, south on the left.
 * params: { lat: 14.69, ville: 'Dakar', annee: 2025, jour: 60 }
 * state:  { doy, date, decl, elevation, ratio (shadow / stick), direction: 'N' | 'S' | 'none', zenith: [doy] }
 */
(function (D) {
  'use strict';
  const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  D.register('gnomon', (ctx, p) => {
    const Sk = window.GLSky;
    const lat = p.lat == null ? 14.69 : p.lat, year = p.annee || 2025, ville = p.ville || 'Dakar';
    const n = Sk.daysInYear(year);
    const W = 700, H = 360, GX = 350, GY = 280, STICK = 110;
    const svg = ctx.svgBox(W, H, `Un bâton planté à ${ville} et son ombre à midi solaire.`);
    D.h('line', { x1: 30, y1: GY, x2: W - 30, y2: GY, class: 'dg-ground-line' }, svg);
    D.h('text', { x: 36, y: GY + 24, class: 'dg-label' }, svg, 'Sud');
    D.h('text', { x: W - 36, y: GY + 24, class: 'dg-label', 'text-anchor': 'end' }, svg, 'Nord');
    const ray = D.h('line', { class: 'dg-ray' }, svg);
    const sun = D.h('circle', { r: 13, class: 'dg-sun' }, svg);
    const shadow = D.h('line', { x1: GX, y1: GY, y2: GY, class: 'dg-shadow-line' }, svg);
    D.h('line', { x1: GX, y1: GY, x2: GX, y2: GY - STICK, class: 'dg-ink-strong' }, svg);
    const elArc = D.h('path', { class: 'dg-thin' }, svg);
    const elT = D.h('text', { class: 'dg-label-mono' }, svg);
    // the year as a ruler, with the zenith days marked
    const RX0 = 60, RX1 = W - 60, RY = 330;
    const rx = d => RX0 + (d - 1) / (n - 1) * (RX1 - RX0);
    D.h('line', { x1: RX0, y1: RY, x2: RX1, y2: RY, class: 'dg-thin' }, svg);
    const zen = Sk.zenithDays(lat, year);
    zen.forEach(z => { D.h('line', { x1: rx(z.day), y1: RY - 8, x2: rx(z.day), y2: RY + 8, class: 'dg-ink-strong' }, svg); });
    const cursor = D.h('g', { class: 'dg-obj is-current' }, svg);
    D.h('circle', { cx: 0, cy: RY, r: 8, class: 'dg-handle' }, cursor);
    let doy = p.jour || 60;
    const dateOf = d => { const x = Sk.dateFromDay(year, d); return x.day + (x.day === 1 ? 'er' : '') + ' ' + MOIS[x.month - 1]; };
    const sl = D.slider(ctx.controls, { label: 'Date', min: 1, max: n, step: 1, value: doy, format: v => dateOf(v) + ' ' + year });
    sl.on(v => { doy = v; draw(); });
    D.drag(svg, cursor, q => { doy = Math.round(1 + (Math.min(RX1, Math.max(RX0, q.x)) - RX0) / (RX1 - RX0) * (n - 1)); sl.set(doy, true); draw(); });
    function state() {
      const decl = Sk.declination(doy, 12, year), sh = Sk.noonShadow(1, lat, decl);
      return { doy, date: dateOf(doy) + ' ' + year, decl, elevation: sh.elevation, ratio: sh.length, direction: sh.direction, zenith: zen.map(z => z.day) };
    }
    function draw() {
      const s = state();
      // Sun on the side opposite to the shadow; elevation measured from the ground
      const side = s.direction === 'N' ? -1 : s.direction === 'S' ? 1 : -1;     // Sun south (left) when the shadow points north
      const e = s.elevation * Math.PI / 180, R = 220;
      const sx = GX + side * R * Math.cos(e), sy = GY - R * Math.sin(e);
      D.attr(sun, { cx: sx.toFixed(1), cy: Math.max(16, sy).toFixed(1) });
      const L = Math.min(300, STICK * s.ratio);
      D.attr(ray, { x1: sx.toFixed(1), y1: sy.toFixed(1), x2: (GX - side * L).toFixed(1), y2: GY });
      D.attr(shadow, { x2: (GX - side * L).toFixed(1) });
      D.attr(elArc, { d: `M${GX + side * 40},${GY} A40,40 0 0 ${side > 0 ? 0 : 1} ${(GX + side * 40 * Math.cos(e)).toFixed(1)},${(GY - 40 * Math.sin(e)).toFixed(1)}` });
      D.attr(elT, { x: GX + side * 48 + (side < 0 ? -40 : 0), y: GY - 10 }); elT.textContent = D.fmt(s.elevation, 0) + '°';
      D.attr(cursor, { transform: `translate(${rx(doy).toFixed(1)},0)` });
      const dir = s.direction === 'none' ? 'Pas d’ombre : le Soleil est au zénith.' : `L’ombre de midi pointe vers le ${s.direction === 'N' ? 'nord' : 'sud'}.`;
      ctx.readoutHtml(`<span>${s.date}, midi solaire à ${D.esc(ville)}</span><span>${dir}</span><span>Hauteur du Soleil : ${D.val(s.elevation, 1, '°', 'GLSky.noonElevation', [lat, Math.round(s.decl * 100) / 100])}</span><span>Ombre : ${D.val(s.ratio, 2, '× la hauteur du bâton', 'GLSky.noonShadow', [1, lat, Math.round(s.decl * 100) / 100])}</span>`);
      ctx.emit(s);
    }
    draw();
    return { state, set(q) { if (q.jour) { doy = q.jour; sl.set(doy, true); draw(); } }, reveal() { const z = zen[0] ? zen[0].day : 172; return D.tween(doy, z, 1200, v => { doy = Math.round(v); sl.set(doy, true); draw(); }); } };
  });
})(window.GLDiagram);
