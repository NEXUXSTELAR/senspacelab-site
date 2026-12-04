/* seasons — the same beam of sunlight falls on squared paper at noon, in three towns and on a chosen date.
 * The lower the Sun, the more squares the beam covers: each square gets less light. Distance to the Sun plays
 * almost no part (the bet of A3). Engine: GLSky.declination, noonElevation. The squares are drawn, not counted
 * in a printed number (only the noon elevation, an engine value, is written).
 * params: { villes: ['dakar', 'paris', 'lecap'], jour: 172, annee: 2025 }
 * state:  { doy, decl, towns: [{ id, elevation }] }
 */
(function (D) {
  'use strict';
  // latitudes: Dakar from GLMission.PLACES ; Paris 48,86° N and Le Cap 33,92° S (rounded city-centre values)
  const TOWNS = { dakar: { nom: 'Dakar', lat: null }, paris: { nom: 'Paris', lat: 48.86 }, lecap: { nom: 'Le Cap', lat: -33.92 } };
  const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  D.register('seasons', (ctx, p) => {
    const Sk = window.GLSky, M = window.GLMission;
    TOWNS.dakar.lat = M && M.PLACES.dakar ? M.PLACES.dakar.lat : 14.69;
    const ids = (p.villes || ['dakar', 'paris', 'lecap']).filter(i => TOWNS[i]);
    const year = p.annee || 2025, n = Sk.daysInYear(year);
    const PW = 230, W = ids.length * PW + 20, H = 330, BEAM = 60, SQ = 20;
    const svg = ctx.svgBox(W, H, 'Le même faisceau de lumière à midi sur du papier quadrillé, dans plusieurs villes.');
    const panels = ids.map((id, i) => {
      const x0 = 10 + i * PW, gy = 250;
      const g = D.h('g', {}, svg);
      for (let k = 0; k <= 10; k++) D.h('line', { x1: x0 + k * SQ, y1: gy, x2: x0 + k * SQ, y2: gy + 10, class: 'dg-grid' }, g);
      D.h('line', { x1: x0, y1: gy, x2: x0 + 10 * SQ, y2: gy, class: 'dg-ground-line' }, g);
      D.h('text', { x: x0 + 100, y: gy + 14, dy: '1em', class: 'dg-label', 'text-anchor': 'middle' }, g, TOWNS[id].nom);   // em offsets: the labels grow with the drawing's scale
      const beam = D.h('polygon', { class: 'dg-beam' }, g);
      const lit = D.h('rect', { y: gy - 3, height: 6, class: 'dg-lit' }, g);
      const t = D.h('text', { x: x0 + 100, y: gy + 14, dy: '2.4em', class: 'dg-label-mono', 'text-anchor': 'middle' }, g);
      return { id, x0, gy, beam, lit, t };
    });
    let doy = p.jour || 172;
    const dateOf = d => { const x = Sk.dateFromDay(year, d); return x.day + (x.day === 1 ? 'er' : '') + ' ' + MOIS[x.month - 1]; };
    const sl = D.slider(ctx.controls, { label: 'Date', min: 1, max: n, step: 1, value: doy, format: v => dateOf(v) + ' ' + year });
    sl.on(v => { doy = v; draw(); });
    function state() { const decl = Sk.declination(doy, 12, year); return { doy, decl, towns: ids.map(id => ({ id, nom: TOWNS[id].nom, lat: TOWNS[id].lat, elevation: Sk.noonElevation(TOWNS[id].lat, decl) })) }; }
    function draw() {
      const s = state();
      s.towns.forEach((tw, i) => {
        const pn = panels[i], e = Math.max(1, tw.elevation) * Math.PI / 180;
        const foot = Math.min(10 * SQ, BEAM / Math.sin(e));        // length lit on the ground
        const cx = pn.x0 + 100 - foot / 2;
        // beam: two parallel rays coming down at the Sun elevation
        const dx = Math.cos(e) * 200, dy = Math.sin(e) * 200;
        D.attr(pn.beam, { points: [[cx - dx, pn.gy - dy], [cx + foot - dx, pn.gy - dy], [cx + foot, pn.gy], [cx, pn.gy]].map(q => D.pt(q[0], q[1])).join(' ') });
        D.attr(pn.lit, { x: cx.toFixed(1), width: foot.toFixed(1) });
        pn.t.textContent = '';   // the elevation is in the readout under the drawing: one label line per town
      });
      ctx.readoutHtml(`<span>${dateOf(doy)} ${year}, midi solaire</span>` + s.towns.map(tw => `<span>${tw.nom} : Soleil à ${D.val(tw.elevation, 0, '°', 'GLSky.noonElevation', [tw.lat, Math.round(s.decl * 100) / 100])} au-dessus de l’horizon</span>`).join(''));
      ctx.emit(s);
    }
    draw();
    return { state, set(q) { if (q.jour) { doy = q.jour; sl.set(doy, true); draw(); } }, reveal() { return D.tween(doy, doy < 180 ? 355 : 172, 1400, v => { doy = Math.round(v); sl.set(doy, true); draw(); }); } };
  });
})(window.GLDiagram);
