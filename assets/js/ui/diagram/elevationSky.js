/* elevationSky — a ground station at Dakar and the satellite you pull across its sky. The lower it is on the
 * horizon, the farther it is: the message arrives weaker. True geometry (curved Earth, true altitude).
 * Engines: GLPhysics.slantRange, linkBudget (GaindéSat-1A hypotheses, physics.LINK), minElevationForLink.
 * params: { h: 500, el: 30, ant: 'fixed' | 'yagi', env: 'city' | 'quiet', mode: 'decouverte' | 'bilan', antenne: true }
 * state:  { el, h, d, margin, ok, minEl, ant }
 */
(function (D) {
  'use strict';
  D.register('elevationSky', (ctx, p) => {
    const P = window.GLPhysics, RE = P.C.R_EARTH;
    const W = 700, H = 400, GX = 140, GY = 330;          // station on screen
    const S = 240 / 2000;                                // px per km (the view spans about 5 000 km)
    const h = p.h || 500;
    let el = p.el == null ? 30 : p.el, ant = p.ant || 'fixed';
    const env = p.env || 'city', bilan = p.mode === 'bilan';
    const svg = ctx.svgBox(W, H, 'Une station au sol à Dakar et le satellite dans son ciel, avec la distance qui les sépare.');
    // Earth centre is straight below the station
    const ECX = GX, ECY = GY + RE * S;
    D.h('path', { d: `M0,${(ECY - Math.sqrt((RE * S) ** 2 - GX ** 2)).toFixed(1)} A${RE * S},${RE * S} 0 0 1 ${W},${(ECY - Math.sqrt((RE * S) ** 2 - (W - GX) ** 2)).toFixed(1)}`, class: 'dg-ground' }, svg);
    const orbitR = (RE + h) * S;
    D.h('path', { d: `M0,${(ECY - Math.sqrt(orbitR ** 2 - GX ** 2)).toFixed(1)} A${orbitR},${orbitR} 0 0 1 ${W},${(ECY - Math.sqrt(orbitR ** 2 - (W - GX) ** 2)).toFixed(1)}`, class: 'dg-orbit' }, svg);
    D.h('text', { x: W - 10, y: (ECY - Math.sqrt(orbitR ** 2 - (W - GX) ** 2)).toFixed(1) - 8, class: 'dg-label', 'text-anchor': 'end' }, svg, 'orbite à ' + D.fmt(h, 0) + ' km');
    // local horizon and elevation arc
    D.h('line', { x1: GX, y1: GY, x2: W, y2: GY, class: 'dg-dash' }, svg);
    D.h('text', { x: W - 10, y: GY + 18, class: 'dg-caption', 'text-anchor': 'end' }, svg, 'horizon de la station');
    const arc = D.h('path', { class: 'dg-thin' }, svg);
    const elT = D.h('text', { class: 'dg-label-mono' }, svg);
    const sight = D.h('line', { x1: GX, y1: GY, class: 'dg-sight' }, svg);
    const dT = D.h('text', { class: 'dg-label-mono', 'text-anchor': 'middle' }, svg);
    // station: a mast and an antenna
    D.h('path', { d: `M${GX - 12},${GY} L${GX},${GY - 26} L${GX + 12},${GY} M${GX},${GY - 26} L${GX},${GY - 36}`, class: 'dg-ink' }, svg);
    D.h('text', { x: GX - 16, y: GY + 20, class: 'dg-label', 'text-anchor': 'middle' }, svg, 'Dakar');
    const sat = D.h('g', { class: 'dg-obj is-current' }, svg);
    D.h('rect', { x: -7, y: -7, width: 14, height: 14, class: 'dg-handle' }, sat);
    const gauge = D.h('g', { transform: `translate(${W - 170},24)` }, svg);
    const gBox = D.h('rect', { x: 0, y: 0, width: 150, height: 34, rx: 4, class: 'dg-verdict' }, gauge);
    const gTxt = D.h('text', { x: 75, y: 22, class: 'dg-verdict-text', 'text-anchor': 'middle' }, gauge);
    // the verdict box follows its text (the label size grows when the drawing is scaled down)
    function fitBox() { try { const b = gTxt.getBBox(); if (!b.width) return; const w = b.width + 20, hh = b.height + 10; D.attr(gBox, { x: (150 - w).toFixed(1), y: (b.y - 5).toFixed(1), width: w.toFixed(1), height: hh.toFixed(1) }); D.attr(gTxt, { x: (150 - w / 2).toFixed(1) }); } catch (e) { /* not rendered yet */ } }
    svg.addEventListener('dg:scale', fitBox);
    const sl = D.slider(ctx.controls, { label: 'Élévation du satellite dans le ciel', min: 0, max: 90, step: 1, value: el, digits: 0, unit: '°' });
    sl.on(x => { el = x; draw(); });
    let antChoice = null;
    if (p.antenne !== false) antChoice = D.choice(ctx.controls, 'Antenne au sol', [['fixed', 'Fixe'], ['yagi', 'Yagi qui suit']], ant, v => { ant = v; draw(); });
    D.drag(svg, sat, q => {
      // elevation of the pointer seen from the station, projected on the orbit
      const a = Math.atan2(GY - q.y, q.x - GX) * 180 / Math.PI;
      el = Math.round(Math.max(0, Math.min(90, a))); sl.set(el, true); draw();
    });
    const v3 = D.scene3d(ctx, 'Station de Dakar et satellite', (scene, s) => {
      scene.setStations([{ id: 'dakar', lat: 14.69, lon: -17.45, label: 'Dakar', kind: s.ant === 'yagi' ? 'yagi' : 'dish', minElDeg: s.minEl || 0 }]);
      scene.setOrbit('lecon', { kind: 'circular', hKm: s.h, incDeg: 97.4 }, { status: 'mine', label: 'Orbite à ' + D.fmt(s.h, 0) + ' km' });
      // the station is the subject: frame Dakar and its cone of visibility once, the learner can then turn the globe
      if (!flown && scene.flyTo) { flown = true; scene.flyTo({ lat: 14.69, lon: -17.45 }, { ms: 0 }); }
    });
    let flown = false;
    function state() {
      const lb = P.linkBudget(el, h, ant, env);
      return { el, e: el, h, d: P.slantRange(el, h), margin: lb.margin, ok: lb.margin >= 0, minEl: P.minElevationForLink(h, ant, env), ant };
    }
    function draw() {
      const s = state(), e = el * Math.PI / 180;
      const sx = GX + s.d * Math.cos(e) * S, sy = GY - s.d * Math.sin(e) * S;
      D.attr(sat, { transform: `translate(${sx.toFixed(1)},${sy.toFixed(1)})` });
      D.attr(sight, { x2: sx.toFixed(1), y2: sy.toFixed(1) });
      sight.classList.toggle('is-ok', s.ok);
      D.attr(arc, { d: `M${GX + 54},${GY} A54,54 0 0 0 ${(GX + 54 * Math.cos(e)).toFixed(1)},${(GY - 54 * Math.sin(e)).toFixed(1)}` });
      D.attr(elT, { x: GX + 60, y: GY - 8 }); elT.textContent = D.fmt(el, 0) + '°';
      const steep = Math.sin(e) > 0.5;   // a steep line: the label goes beside it, its end clear of the mast
      D.attr(dT, { x: ((GX + sx) / 2 - (steep ? 10 : 14) * Math.sin(e)).toFixed(1), y: ((GY + sy) / 2 - 14 * Math.cos(e) + (steep ? 4 : 0)).toFixed(1), 'text-anchor': steep ? 'end' : 'middle' }); dT.textContent = D.fmt(s.d, 0) + ' km';
      gauge.setAttribute('data-ok', String(s.ok)); gBox.setAttribute('data-ok', String(s.ok));
      gTxt.textContent = s.ok ? 'Le message passe' : 'Le message ne passe pas';
      fitBox();
      const dHtml = D.val(s.d, 0, 'km', 'GLPhysics.slantRange', [el, h], { domain: 'Terre sphérique, rayon équatorial' });
      let html = `<span>Distance au satellite : ${dHtml}</span>`;
      if (bilan || document.documentElement.dataset.depth !== 'decouverte') html += `<span>Marge du bilan de liaison : ${D.val(s.margin, 1, 'dB', 'GLPhysics.linkBudget', [el, h, ant, env], { note: 'hypothèses de liaison de GaindéSat-1A (physics.LINK)' })}</span>`;
      if (s.minEl != null) html += `<span>Le message passe au-dessus de ${D.val(s.minEl, 1, '°', 'GLPhysics.minElevationForLink', [h, ant, env])}</span>`;
      ctx.readoutHtml(html);
      if (v3) v3.update(s);
      ctx.emit(s);
    }
    draw();
    return {
      state,
      set(q) { if (q.el != null) { el = q.el; sl.set(el, true); } if (q.ant) { ant = q.ant; if (antChoice) antChoice.set(ant); } draw(); },
      reveal() { const lo = p.sweep ? p.sweep[0] : 5, hi = p.sweep ? p.sweep[1] : 90; el = lo; return D.tween(lo, hi, 1800, x => { el = Math.round(x); sl.set(el, true); draw(); }, u => u); },
      dispose() { if (v3) v3.dispose(); },
    };
  });
})(window.GLDiagram);
