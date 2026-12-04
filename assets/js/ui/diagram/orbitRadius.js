/* orbitRadius — pull a circular orbit higher or lower; the period, the speed and the turns per day follow.
 * vue 'kepler': the T² = f(r³) plot fills point by point (1A, ISS, GPS, geostationary and your orbit).
 * Engines: GLPhysics.period, circularSpeed, revsPerDay, gravityAt, geoAltitude. True scale (Earth radius = 6 378 km).
 * The satellite runs on linear (physical) time: one real minute = PLAY_RATE ms on screen, the same for every orbit.
 * params: { h: 500, min: 200, max: 40000, vue: 'orbite' | 'kepler', points: ['1a', 'iss', 'gps', 'geo'] }
 * state:  { h, periodMin, speed, revs, gravity, r }
 * Reference altitudes: 1A = first published TLE (GL_TLES[0].alt, CelesTrak) ; ISS 400 km (NASA) ; GPS 20 200 km (gps.gov) ;
 * geostationary = GLPhysics.geoAltitude().
 */
(function (D) {
  'use strict';
  const PLAY_MS_PER_MIN = 40;   // 95 min LEO turn -> 3.8 s ; geostationary -> 57.6 s
  D.register('orbitRadius', (ctx, p) => {
    const P = window.GLPhysics, RE = P.C.R_EARTH;
    const min = p.min || 200, max = p.max || 40000;
    const kepler = p.vue === 'kepler';
    const W = kepler ? 900 : 560, H = 520, CX = 280, CY = 260;
    const S = 230 / (RE + max);
    const svg = ctx.svgBox(W, H, kepler ? 'Une orbite autour de la Terre et le graphe de la période au carré en fonction du rayon au cube.' : 'Une orbite circulaire autour de la Terre, à l’échelle.');
    D.h('circle', { cx: CX, cy: CY, r: RE * S, class: 'dg-earth' }, svg);
    D.h('path', { d: D.arcPath(CX, CY, RE * S, -5, 5), class: 'dg-ink-strong' }, svg);
    const orbit = D.h('circle', { cx: CX, cy: CY, class: 'dg-orbit-mine' }, svg);
    const cote = D.h('line', { class: 'dg-cote' }, svg);
    const coteT = D.h('text', { class: 'dg-label-mono', 'text-anchor': 'middle' }, svg);
    const sat = D.h('g', { class: 'dg-obj is-current' }, svg);
    D.h('rect', { x: -6, y: -6, width: 12, height: 12, class: 'dg-handle' }, sat);
    const refs = refPoints(p.points || ['1a', 'iss', 'gps', 'geo'], P);
    // Kepler plot
    let plot = null;
    if (kepler) plot = keplerPlot(svg, refs, P, 580, 40, 290, 420);
    let h = p.h || 500, phase = 0, last = performance.now(), anim = 0;
    const sl = D.slider(ctx.controls, { label: 'Altitude de l’orbite', min, max, step: 10, value: h, log: true, digits: 0, unit: 'km' });
    sl.on(x => { h = x; draw(); });
    D.drag(svg, sat, q => { const r = Math.hypot(q.x - CX, q.y - CY) / S; h = Math.round(Math.max(min, Math.min(max, r - RE)) / 10) * 10; phase = Math.atan2(q.x - CX, CY - q.y); sl.set(h, true); draw(); });
    const v3 = D.scene3d(ctx, 'Orbite circulaire autour de la Terre', (scene, s) => {
      scene.setEarth({ night: false, senegal: true });
      scene.setOrbit('lecon', { kind: 'circular', hKm: s.h, incDeg: 0 }, { status: 'mine', track: false });
    });
    function state() { return { h, periodMin: P.period(h) / 60, speed: P.circularSpeed(h), revs: P.revsPerDay(h), gravity: P.gravityAt(h), r: RE + h }; }
    function draw() {
      const s = state(), r = (RE + h) * S;
      D.attr(orbit, { r: r.toFixed(2) });
      D.attr(cote, { x1: CX, y1: CY + 0.5, x2: CX - r, y2: CY + 0.5 });
      D.attr(coteT, { x: CX - r / 2, y: CY - 8 }); coteT.textContent = 'r = ' + D.fmt(RE + h, 0) + ' km';
      placeSat();
      const per = s.periodMin >= 120 ? D.val(s.periodMin / 60, 1, 'h', 'GLPhysics.period', [h], { note: 'période en secondes ÷ 3 600' }) : D.val(s.periodMin, 1, 'min', 'GLPhysics.period', [h], { note: 'période en secondes ÷ 60' });
      ctx.readoutHtml(`<span>Un tour : ${per}</span><span>Vitesse : ${D.val(s.speed, 2, 'km/s', 'GLPhysics.circularSpeed', [h])}</span><span>${D.val(s.revs, 1, 'tours par jour', 'GLPhysics.revsPerDay', [h])}</span>`);
      if (plot) plot.current(h);
      if (v3) v3.update(s);
      ctx.emit(s);
    }
    function placeSat() { const r = (RE + h) * S; D.attr(sat, { transform: `translate(${(CX + r * Math.sin(phase)).toFixed(1)},${(CY - r * Math.cos(phase)).toFixed(1)})` }); }
    function loop(now) {
      const dt = Math.min(100, now - last); last = now;
      if (!D.reduced() && !document.hidden) { phase += 2 * Math.PI * (dt / PLAY_MS_PER_MIN) / (P.period(h) / 60); placeSat(); }
      anim = requestAnimationFrame(loop);
    }
    anim = requestAnimationFrame(loop);
    draw();
    return {
      state,
      set(q) { if (q.h) { h = q.h; sl.set(h, true); draw(); } },
      reveal() { const target = p.revele || (p.sweep && p.sweep[1]) || P.geoAltitude(); if (p.sweep) { h = p.sweep[0]; sl.set(h, true); draw(); } return D.tween(h, target, 1100, x => { h = x; sl.set(x, true); draw(); }).then(() => { if (plot) plot.showAll(); }); },
      dispose() { cancelAnimationFrame(anim); if (v3) v3.dispose(); },
    };
  });

  function refPoints(ids, P) {
    const t = window.GL_TLES && window.GL_TLES[0];
    const all = {
      '1a': t ? { id: '1a', label: 'GaindéSat-1A', h: t.alt } : null,
      iss: { id: 'iss', label: 'ISS', h: 400 },
      gps: { id: 'gps', label: 'GPS', h: 20200 },
      geo: { id: 'geo', label: 'Géostationnaire', h: P.geoAltitude() },
    };
    return ids.map(i => all[i]).filter(Boolean);
  }

  /** T² (h²) against r³ (10¹² km³): a straight line through the origin for every satellite of the Earth. */
  function keplerPlot(svg, refs, P, x0, y0, w, hgt) {
    const RE = P.C.R_EARTH;
    const rMax = RE + 45000, xMax = rMax ** 3 / 1e12, tMax = (P.period(45000) / 3600) ** 2;
    const X = r3 => x0 + r3 / xMax * w, Y = t2 => y0 + hgt - t2 / tMax * hgt;
    const g = D.h('g', { class: 'dg-plot' }, svg);
    D.h('line', { x1: x0, y1: y0 + hgt, x2: x0 + w, y2: y0 + hgt, class: 'dg-ink' }, g);
    D.h('line', { x1: x0, y1: y0, x2: x0, y2: y0 + hgt, class: 'dg-ink' }, g);
    D.h('text', { x: x0 + w, y: y0 + hgt + 30, class: 'dg-label', 'text-anchor': 'end' }, g, 'r³ (10¹² km³)');
    D.h('text', { x: x0 - 8, y: y0 - 12, class: 'dg-label' }, g, 'T² (h²)');
    [0, 25, 50, 75].forEach(v => { const x = X(v); if (x > x0 + w) return; D.h('line', { x1: x, y1: y0 + hgt, x2: x, y2: y0 + hgt + 5, class: 'dg-ink' }, g); D.h('text', { x, y: y0 + hgt + 17, class: 'dg-label-mono', 'text-anchor': 'middle' }, g, String(v)); });
    [0, 200, 400, 600].forEach(v => { const y = Y(v); if (y < y0) return; D.h('line', { x1: x0 - 5, y1: y, x2: x0, y2: y, class: 'dg-ink' }, g); D.h('text', { x: x0 - 8, y: y + 4, class: 'dg-label-mono', 'text-anchor': 'end' }, g, String(v)); });
    const line = D.h('line', { x1: X(0), y1: Y(0), x2: X(xMax), y2: Y(tMax), class: 'dg-dash', hidden: true }, g);
    const nodes = refs.map(r => {
      const R = RE + r.h, n = D.h('g', { class: 'dg-ref', hidden: true }, g);
      const cx = X(R ** 3 / 1e12), cy = Y((P.period(r.h) / 3600) ** 2);
      D.h('circle', { cx, cy, r: 4, class: 'dg-ink-fill' }, n);
      D.h('text', { x: cx + 8, y: cy - 6, class: 'dg-label' }, n, r.label);
      return n;
    });
    const cur = D.h('circle', { r: 6, class: 'dg-handle' }, g);
    let seen = 0;
    return {
      current(h) { const R = RE + h; D.attr(cur, { cx: X(R ** 3 / 1e12), cy: Y((P.period(h) / 3600) ** 2) }); seen++; if (seen > 1) nodes.slice(0, Math.min(nodes.length, Math.floor(seen / 6))).forEach(n => { n.hidden = false; }); },
      showAll() { nodes.forEach(n => { n.hidden = false; }); line.hidden = false; },
    };
  }
})(window.GLDiagram);
