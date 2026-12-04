/* shadowCylinder — the orbit plane seen face-on, the Sun to the left, Earth's cylindrical shadow behind the Earth.
 * Exact geometry: with the Sun at angle β above the orbit plane, the shadow cut by the plane is the half-ellipse
 * y² + (x·sin β)² < R² on the night side (an infinite strip of half-width R when β = 0). The arc of the orbit inside
 * it is the same quantity GLPhysics.eclipseFraction(h, β) computes, so the drawing and the number agree.
 * params: { h: 500, beta: 0, commande: 'sat' | 'beta' | 'h' }
 * state:  { h, beta, fraction, shadowMin, periodMin, inShadow, angle }
 */
(function (D) {
  'use strict';
  D.register('shadowCylinder', (ctx, p) => {
    const P = window.GLPhysics, RE = P.C.R_EARTH;
    const W = 640, H = 420, CX = 330, CY = 210, S = 120 / RE;
    const svg = ctx.svgBox(W, H, 'Le plan de l’orbite vu de face, le Soleil à gauche et l’ombre de la Terre derrière elle.');
    const defs = D.h('defs', {}, svg);
    const pat = D.h('pattern', { id: 'dg-hatch-' + Math.random().toString(36).slice(2, 7), width: 7, height: 7, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' }, defs);
    D.h('line', { x1: 0, y1: 0, x2: 0, y2: 7, class: 'dg-hatch' }, pat);
    // sun rays
    for (let k = -3; k <= 3; k++) D.h('line', { x1: 20, y1: CY + k * 46, x2: 110, y2: CY + k * 46, class: 'dg-ray', 'marker-end': '' }, svg);
    D.h('circle', { cx: 24, cy: 30, r: 14, class: 'dg-sun' }, svg);
    D.h('text', { x: 46, y: 35, class: 'dg-label' }, svg, 'Soleil');
    const shadow = D.h('path', { fill: `url(#${pat.id})`, class: 'dg-shadow' }, svg);
    const shadowEdge = D.h('path', { class: 'dg-thin' }, svg);
    D.h('path', { d: `M${CX},${CY - RE * S} A${RE * S},${RE * S} 0 0 0 ${CX},${CY + RE * S}`, class: 'dg-earth-day' }, svg);
    D.h('circle', { cx: CX, cy: CY, r: RE * S, class: 'dg-earth' }, svg);
    D.h('path', { d: `M${CX},${CY - RE * S} A${RE * S},${RE * S} 0 0 1 ${CX},${CY + RE * S}`, class: 'dg-earth-night' }, svg);
    const orbit = D.h('circle', { cx: CX, cy: CY, class: 'dg-orbit' }, svg);
    const dark = D.h('path', { class: 'dg-orbit-dark' }, svg);
    const sat = D.h('g', { class: 'dg-obj is-current' }, svg);
    D.h('rect', { x: -7, y: -7, width: 14, height: 14, class: 'dg-handle' }, sat);
    const batt = D.h('g', { transform: `translate(${W - 70},${H - 120})` }, svg);
    D.h('rect', { x: 0, y: 0, width: 26, height: 90, rx: 3, class: 'dg-ink-box' }, batt);
    D.h('rect', { x: 8, y: -5, width: 10, height: 5, class: 'dg-ink-fill' }, batt);
    const level = D.h('rect', { x: 3, width: 20, class: 'dg-level' }, batt);
    D.h('text', { x: 13, y: 108, class: 'dg-caption', 'text-anchor': 'middle' }, batt, 'batterie');
    let h = p.h || 500, beta = p.beta || 0, angle = Math.PI * 0.75, charge = 0.8, anim = 0, last = performance.now(), playing = false;
    const cmd = p.commande || 'sat';
    let sl;
    if (cmd === 'beta') { sl = D.slider(ctx.controls, { label: 'Angle β entre le Soleil et le plan de l’orbite', min: 0, max: 90, step: 1, value: beta, digits: 0, unit: '°' }); sl.on(x => { beta = x; draw(); }); }
    else if (cmd === 'h') { sl = D.slider(ctx.controls, { label: 'Altitude', min: 200, max: 36000, step: 10, value: h, log: true, digits: 0, unit: 'km' }); sl.on(x => { h = x; draw(); }); }
    else { sl = D.slider(ctx.controls, { label: 'Position du satellite sur son orbite', min: 0, max: 359, step: 1, value: 135, digits: 0, unit: '°' }); sl.on(x => { angle = x * Math.PI / 180; draw(); }); }
    const play = D.h('button', { type: 'button', class: 'btn btn-line btn-sm', 'aria-pressed': 'false' }, ctx.controls, 'Faire tourner');
    play.addEventListener('click', () => { playing = !playing; play.setAttribute('aria-pressed', String(playing)); play.textContent = playing ? 'Pause' : 'Faire tourner'; });
    D.drag(svg, sat, q => { angle = Math.atan2(q.x - CX, CY - q.y); if (angle < 0) angle += 2 * Math.PI; if (cmd === 'sat') sl.set(Math.round(angle * 180 / Math.PI) % 360, true); draw(); });
    /* 3D: same altitude and same angle β as the drawing. The plane is tilted (98°, like an Earth-observation orbit) and
     * turned so that the Sun makes the angle β with it today (GLScene.raanForBeta, clamped to what 98° allows). */
    let waiting = false;
    const v3 = D.scene3d(ctx, 'Ombre de la Terre et orbite', function configure(scene, s) {
      const inc = 98;
      let raan = 0;
      // the orbit module of the scene loads on demand: until it is there, draw the plane and redo it when ready
      try { raan = window.GLScene.raanForBeta(s.beta || 0, inc, Date.now()); } catch (e) { if (!waiting && scene.ready) { waiting = true; scene.ready.then(() => { waiting = false; configure(scene, state()); }); } }
      scene.setOrbit('lecon', { kind: 'circular', hKm: s.h, incDeg: inc, raanDeg: raan }, { status: 'mine', shadow: true, label: 'Orbite à ' + D.fmt(s.h, 0) + ' km, β = ' + D.fmt(s.beta || 0, 0) + '°' });
    });
    const inShadowAt = a => { const r = RE + h, x = -r * Math.sin(a + 0), y = r * Math.cos(a); const sb = Math.sin(beta * Math.PI / 180); return x > 0 ? false : (y * y + (x * sb) ** 2 < RE * RE); };
    // x axis points to the Sun (left on screen): screen x = CX - x ; angle a measured from screen-up, clockwise
    function shadowPath() {
      const sb = Math.sin(beta * Math.PI / 180), R = RE * S;
      if (sb < 1e-3) return `M${CX},${CY - R} L${W},${CY - R} L${W},${CY + R} L${CX},${CY + R} Z`;
      const a = R / sb;                                     // semi-axis along the Sun line, screen pixels
      return `M${CX},${CY - R} A${a.toFixed(1)},${R} 0 0 1 ${CX},${CY + R} Z`;
    }
    function state() { const f = P.eclipseFraction(h, beta), T = P.period(h) / 60; return { h, beta, fraction: f, shadowMin: f * T, periodMin: T, inShadow: inShadowAt(angle), angle: angle * 180 / Math.PI }; }
    function draw() {
      const s = state(), r = (RE + h) * S;
      D.attr(shadow, { d: shadowPath() }); D.attr(shadowEdge, { d: shadowPath() });
      D.attr(orbit, { r: r.toFixed(1) });
      if (s.fraction > 0) { const half = s.fraction * 180; D.attr(dark, { d: D.arcPath(CX, CY, r, 90 - half, 90 + half) }); dark.removeAttribute('hidden'); } else dark.setAttribute('hidden', '');
      D.attr(sat, { transform: `translate(${(CX + r * Math.sin(angle)).toFixed(1)},${(CY - r * Math.cos(angle)).toFixed(1)})` });
      sat.classList.toggle('is-dark', s.inShadow);
      D.attr(level, { y: (3 + 84 * (1 - charge)).toFixed(1), height: (84 * charge).toFixed(1) });
      ctx.readoutHtml(`<span>${s.inShadow ? 'Le satellite est dans l’ombre : il vit sur sa batterie.' : 'Le satellite est au soleil : ses panneaux rechargent la batterie.'}</span>`
        + `<span>Ombre par tour : ${D.val(s.shadowMin, 1, 'min', 'GLPhysics.eclipseFraction', [h, beta], { note: 'fraction × période', domain: 'orbite circulaire, ombre cylindrique' })} sur ${D.val(s.periodMin, 1, 'min', 'GLPhysics.period', [h])}</span>`
        + `<span>${D.val(100 * s.fraction, 1, '% du tour', 'GLPhysics.eclipseFraction', [h, beta])}</span>`);
      if (v3) v3.update(s);
      ctx.emit(s);
    }
    let lastIn = null;
    function drawSat() {
      const r = (RE + h) * S;
      D.attr(sat, { transform: `translate(${(CX + r * Math.sin(angle)).toFixed(1)},${(CY - r * Math.cos(angle)).toFixed(1)})` });
      D.attr(level, { y: (3 + 84 * (1 - charge)).toFixed(1), height: (84 * charge).toFixed(1) });
    }
    function loop(now) {
      const dt = Math.min(100, now - last); last = now;
      if (playing && !document.hidden) {
        angle = (angle + 2 * Math.PI * dt / 6000) % (2 * Math.PI);     // one turn in 6 s, linear (physical time)
        if (cmd === 'sat') sl.set(Math.round(angle * 180 / Math.PI) % 360, true);
      }
      // qualitative battery: drains in shadow, charges in sunlight (no number: the gauge has no engine value)
      const inS = inShadowAt(angle);
      if (playing) charge = Math.min(1, Math.max(0.15, charge + (inS ? -1 : 0.55) * dt / 9000));
      if (playing) { if (inS !== lastIn) draw(); else drawSat(); }
      lastIn = inS;
      anim = requestAnimationFrame(loop);
    }
    if (p.play && !D.reduced()) { playing = true; play.setAttribute('aria-pressed', 'true'); play.textContent = 'Pause'; }
    draw();
    if (!D.reduced()) anim = requestAnimationFrame(loop);
    return {
      state,
      set(q) { if (q.beta != null) beta = q.beta; if (q.h) h = q.h; draw(); },
      reveal() { playing = !D.reduced(); play.setAttribute('aria-pressed', String(playing)); play.textContent = playing ? 'Pause' : 'Faire tourner'; draw(); return Promise.resolve(); },
      dispose() { cancelAnimationFrame(anim); if (v3) v3.dispose(); },
    };
  });
})(window.GLDiagram);
