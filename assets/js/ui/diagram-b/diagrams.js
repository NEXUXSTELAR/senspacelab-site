/* SenSpaceLab v7 — diagrams of the second half of the lessons (lot H, agent H2), on the GLDiagram API of
 * js/ui/diagram/core.js (H1): register(name, factory(ctx, params) -> { state, set, reveal, dispose }).
 * Every number comes from an engine call (GLPhysics, GLMission, through GLDiagramB) and carries the mark C.
 *   quarterWave   B4  : a whip antenna you lengthen until it matches λ/4
 *   keplerPlot    C2  : T² against r³ (log axes), satellites added one by one, all on one line
 *   rocket        C5  : Tsiolkovski, mass ratio and stages
 *   nodalDrift    D2  : the orbit plane seen from the pole, drifting day after day (J2) while the Sun turns
 *   passTimeline  D3  : four days of passes over chosen stations, longest wait highlighted
 *   betaCurve     D6  : shadow fraction against β, with the cut-off β*
 * Needs GLDiagram, GLDiagramB (calc.js), GLPhysics, GLMission. Classic script, file:// friendly. */
(function (root) {
  'use strict';
  const D = root.GLDiagram, B = root.GLDiagramB;
  if (!D || !B) return;
  const P = root.GLPhysics, M = root.GLMission;
  const INK = 'var(--ink)', INK3 = 'var(--ink-3)', LINE = 'var(--line)', ACC = 'var(--accent)', MINE = 'var(--mine)', SUN = 'var(--sun)';
  const clear = g => { while (g.firstChild) g.firstChild.remove(); };
  const T = (g, x, y, text, cls = 'dg-caption', anchor = 'start') => D.h('text', { x, y, class: cls, 'text-anchor': anchor, style: `fill:${INK3};font-size:max(13px, var(--dg-min, 0px))` }, g, text);

  /* ------------------------------------------------------------------ quarterWave (B4) */
  D.register('quarterWave', (ctx, p) => {
    const f = p.f || 401.8;
    let len = p.len || 35, fr = f;
    const W = 760, H = 300, X0 = 80, Y = 240, S = 5; // 5 px per cm, the same for the whip and the wave
    const svg = ctx.svgBox(W, H, 'Une antenne en tige au-dessus d’un plan de sol, et la sinusoïde de l’onde radio.');
    const g = D.h('g', {}, svg);
    const sl = D.slider(ctx.controls, { label: 'Longueur de la tige', min: 5, max: 44, step: 0.1, value: len, digits: 1, unit: 'cm' });
    sl.on(v => { len = v; draw(); });
    const sf = D.slider(ctx.controls, { label: 'Fréquence', min: 140, max: 1000, step: 0.1, value: fr, digits: 1, unit: 'MHz', log: true });
    sf.on(v => { fr = v; draw(); });
    function state() {
      const q = B.quarterWaveCm(fr), lam = B.wavelengthCm(fr);
      return { len, f: fr, quarter: q, lambda: lam, match: Math.abs(len - q) / q < 0.03 };
    }
    function draw() {
      const s = state(); clear(g);
      D.h('line', { x1: 40, y1: Y, x2: W - 40, y2: Y, style: `stroke:${INK};stroke-width:1.5` }, g);
      T(g, 40, Y + 22, 'plan de sol');
      // the wave over one wavelength drawn along the x axis, scaled
      const lamPx = s.lambda * S, pts = [];
      for (let x = 0; x <= Math.min(W - X0 - 200, lamPx * 1.5); x += 3) pts.push(D.pt(X0 + 160 + x, 90 - 34 * Math.sin(2 * Math.PI * x / lamPx)));
      D.h('polyline', { points: pts.join(' '), fill: 'none', style: `stroke:${ACC};stroke-width:1.5` }, g);
      const qx = X0 + 160 + lamPx / 4;
      if (qx < W - 40) { D.h('line', { x1: X0 + 160, y1: 140, x2: qx, y2: 140, style: `stroke:${INK};stroke-width:1.5` }, g); D.h('line', { x1: qx, y1: 134, x2: qx, y2: 146, style: `stroke:${INK};stroke-width:1.5` }, g); T(g, (X0 + 160 + qx) / 2, 132, 'λ/4', 'dg-label-mono', 'middle'); }
      // the whip: vertical
      const top = Y - s.len * S;
      D.h('line', { x1: X0, y1: Y, x2: X0, y2: top, class: 'dg-grab', style: `stroke:${s.match ? 'var(--ok)' : MINE};stroke-width:4;stroke-linecap:round` }, g);
      D.h('circle', { cx: X0, cy: top, r: 7, class: 'dg-handle', style: `fill:var(--surface);stroke:${MINE};stroke-width:2` }, g);
      T(g, X0 + 14, top + 4, s.match ? 'accordée' : 'pas accordée', 'dg-label');
      ctx.readoutHtml(`<span>Longueur d’onde : ${D.val(s.lambda, 1, 'cm', 'GLDiagramB.wavelengthCm', [Math.round(fr * 10) / 10])}</span><span>Quart d’onde : ${D.val(s.quarter, 1, 'cm', 'GLDiagramB.quarterWaveCm', [Math.round(fr * 10) / 10])}</span><span>${s.match ? 'La tige mesure un quart d’onde : elle résonne.' : 'Allonge ou raccourcis la tige.'}</span>`);
      ctx.emit(s);
    }
    draw();
    return { state, set(q) { if (q.f) { fr = q.f; sf.set(fr, true); } if (q.len) { len = q.len; sl.set(len, true); } draw(); },
      reveal() { const q = B.quarterWaveCm(fr); return D.tween(len, q, 900, v => { len = v; sl.set(v, true); draw(); }); } };
  });

  /* ------------------------------------------------------------------ keplerPlot (C2) */
  const KNOWN = { 'iss': ['ISS', 420], 'gaindesat-1a': ['GaindéSat-1A', 500], 'gps': ['GPS', 20200], 'geo': ['Géostationnaire', null] };
  D.register('keplerPlot', (ctx, p) => {
    const ids = p.points || Object.keys(KNOWN);
    let shown = 1, mine = 1500;
    const W = 760, H = 380, X0 = 80, Y0 = 30, PW = 640, PH = 300;
    const svg = ctx.svgBox(W, H, 'Graphique du carré de la période en fonction du cube du rayon, en échelles logarithmiques : tous les satellites sont sur une droite.');
    const g = D.h('g', {}, svg);
    const sl = D.slider(ctx.controls, { label: 'Ton satellite', min: 200, max: 40000, step: 10, value: mine, unit: 'km', log: true });
    sl.on(v => { mine = v; draw(); });
    const add = D.h('button', { type: 'button', class: 'btn btn-sm btn-line' }, ctx.controls, 'Ajouter un satellite réel');
    add.addEventListener('click', () => { shown = Math.min(ids.length, shown + 1); draw(); });
    const hOf = id => KNOWN[id][1] == null ? P.geoAltitude() : KNOWN[id][1];
    // log axes: x = log10(r³ in 10¹² km³) from -0.7 to 5.2 ; y = log10(T² in h²) from 0 to 3
    const X = v => X0 + (Math.log10(v) + 0.7) / 5.9 * PW, Yv = v => Y0 + PH - Math.log10(v) / 3 * PH;
    function state() { return { mine, shown: ids.slice(0, shown), point: B.keplerPoint(mine) }; }
    function draw() {
      const s = state(); clear(g);
      D.h('line', { x1: X0, y1: Y0 + PH, x2: X0 + PW, y2: Y0 + PH, style: `stroke:${INK};stroke-width:1` }, g);
      D.h('line', { x1: X0, y1: Y0, x2: X0, y2: Y0 + PH, style: `stroke:${INK};stroke-width:1` }, g);
      T(g, X0 + PW, Y0 + PH + 34, 'r³ (milliers de milliards de km³, échelle log)', 'dg-caption', 'end');
      T(g, X0 - 8, Y0 - 10, 'T² (h², échelle log)', 'dg-caption', 'start');
      // the law, drawn from the engine at many altitudes
      const line = []; for (let h = 200; h <= 40000; h *= 1.15) { const k = B.keplerPoint(h); line.push(D.pt(X(k.r3), Yv(k.T2))); }
      D.h('polyline', { points: line.join(' '), fill: 'none', style: `stroke:${LINE};stroke-width:2` }, g);
      s.shown.forEach(id => { const k = B.keplerPoint(hOf(id)); D.h('circle', { cx: X(k.r3), cy: Yv(k.T2), r: 5, style: `fill:${INK}` }, g); T(g, X(k.r3) + 9, Yv(k.T2) + 4, KNOWN[id][0], 'dg-label'); });
      const k = s.point;
      D.h('circle', { cx: X(k.r3), cy: Yv(k.T2), r: 7, style: `fill:var(--surface);stroke:${MINE};stroke-width:2.5` }, g);
      T(g, X(k.r3) - 9, Yv(k.T2) - 10, 'ton satellite', 'dg-label', 'end');
      ctx.readoutHtml(`<span>Période : ${D.val(k.Th, 2, 'h', 'GLPhysics.period', [mine], { note: 'en secondes dans le moteur, ici en heures' })}</span><span>T²/r³ est le même pour tous : 4π²/GM.</span>`);
      add.disabled = shown >= ids.length;
      ctx.emit(s);
    }
    draw();
    return { state, set(q) { if (q.h) { mine = q.h; sl.set(mine, true); } draw(); }, reveal() { shown = ids.length; draw(); } };
  });

  /* ------------------------------------------------------------------ rocket (C5) */
  D.register('rocket', (ctx, p) => {
    let ve = p.ve || 3, mr = p.mr || 10, stages = p.stages || 1;
    const W = 760, H = 320;
    const svg = ctx.svgBox(W, H, 'Une fusée en coupe : la part de carburant et la vitesse gagnée, comparée à la vitesse de l’orbite basse.');
    const g = D.h('g', {}, svg);
    const sm = D.slider(ctx.controls, { label: 'Rapport de masse par étage (plein / vide)', min: 1.5, max: 20, step: 0.1, value: mr, digits: 1 });
    sm.on(v => { mr = v; draw(); });
    const st = D.choice(ctx.controls, 'Étages', [[1, '1'], [2, '2'], [3, '3']], stages, v => { stages = v; draw(); });
    function state() { return Object.assign({ ve, mr, stages, need: P.deltaVToLEO(500), orbit: P.circularSpeed(500) }, B.rocketDv(ve, mr, stages)); }
    function draw() {
      const s = state(); clear(g);
      // rocket: stages stacked; fuel share drawn as the filled part of each stage
      const x = 90, w = 60, hs = 220 / s.stages;
      for (let i = 0; i < s.stages; i++) {
        const y = 40 + (s.stages - 1 - i) * hs;
        D.h('rect', { x, y, width: w, height: hs - 6, style: `fill:var(--surface);stroke:${INK};stroke-width:1.5` }, g);
        D.h('rect', { x: x + 4, y: y + 4 + (hs - 14) * (1 - s.fuelShare), width: w - 8, height: (hs - 14) * s.fuelShare, style: 'fill:var(--accent-tint)' }, g);
      }
      D.h('path', { d: `M${x},40 L${x + w / 2},12 L${x + w},40 Z`, style: `fill:var(--surface);stroke:${INK};stroke-width:1.5` }, g);
      T(g, x + w / 2, 290, `${D.fmt(s.fuelShare * 100, 0)} % de carburant`, 'dg-label', 'middle');
      // speed bar against the LEO need
      const X0 = 260, X1 = 720, vmax = Math.max(16, s.total + 1), Xv = v => X0 + v / vmax * (X1 - X0);
      D.h('line', { x1: X0, y1: 200, x2: X1, y2: 200, style: `stroke:${INK};stroke-width:1` }, g);
      D.h('rect', { x: X0, y: 170, width: Math.max(1, Xv(s.total) - X0), height: 22, style: `fill:${s.total >= s.need ? 'var(--ok)' : MINE}` }, g);
      D.h('line', { x1: Xv(s.need), y1: 150, x2: Xv(s.need), y2: 210, style: `stroke:${INK};stroke-width:1.5;stroke-dasharray:4 3` }, g);
      T(g, Xv(s.need), 142, 'il faut pour 500 km', 'dg-label', 'middle');
      T(g, X0, 230, 'Δv gagné, sans gravité ni air', 'dg-caption');
      ctx.readoutHtml(`<span>Δv : ${D.val(s.total, 2, 'km/s', 'GLDiagramB.rocketDv', [ve, mr, stages], { note: 'GLPhysics.deltaV par étage, étages identiques' })}</span><span>Rapport de masse total : ${D.val(s.overallRatio, 0, '', 'GLDiagramB.rocketDv', [ve, mr, stages])}</span><span>Nécessaire pour 500 km : ${D.val(s.need, 1, 'km/s', 'GLPhysics.deltaVToLEO', [500])}</span>`);
      ctx.emit(s);
    }
    draw();
    return { state, set(q) { if (q.mr) { mr = q.mr; sm.set(mr, true); } if (q.stages) { stages = q.stages; st.set(stages); } draw(); }, reveal() { stages = 2; st.set(2); draw(); } };
  });

  /* ------------------------------------------------------------------ nodalDrift (D2) */
  D.register('nodalDrift', (ctx, p) => {
    const h = p.h || 500;
    let inc = p.inc === 'sso' || p.inc == null ? Math.round(M.ssoInclination(h) * 10) / 10 : p.inc, day = 0;
    const W = 760, H = 420, CX = 380, CY = 215, R = 130; const LT = 22.5; // plane drawn 22,5° from the Sun line at day 0 (a 10 h 30 orbit), so both lines stay visible
    const svg = ctx.svgBox(W, H, 'La Terre vue du pôle Nord, la trace du plan d’orbite et la direction du Soleil au fil des jours.');
    const g = D.h('g', {}, svg);
    const si = D.slider(ctx.controls, { label: 'Inclinaison', min: 60, max: 110, step: 0.1, value: inc, digits: 1, unit: '°' });
    si.on(v => { inc = v; draw(); });
    const sd = D.slider(ctx.controls, { label: 'Jours écoulés', min: 0, max: 365, step: 1, value: day, unit: 'j' });
    sd.on(v => { day = v; draw(); });
    function state() {
      let rate = B.nodalDriftDegPerDay(h, inc); if (Math.abs(rate) < 1e-9) rate = 0; const sun = 360 / 365.2422;
      return { inc, day, rate, sunRate: sun, node: rate * day, sunAngle: sun * day, sso: Math.abs(rate - sun) < 0.01 };
    }
    function draw() {
      const s = state(); clear(g);
      D.h('circle', { cx: CX, cy: CY, r: R * 0.55, style: `fill:var(--surface-2);stroke:${INK};stroke-width:1.5` }, g);
      T(g, 24, 32, 'Vue depuis le pôle Nord : la Terre au centre', 'dg-caption');
      const ang = a => (a - 90) * Math.PI / 180;
      const sx = CX + Math.cos(ang(s.sunAngle)) * (R + 50), sy = CY + Math.sin(ang(s.sunAngle)) * (R + 50);
      D.h('line', { x1: CX, y1: CY, x2: sx, y2: sy, style: `stroke:${INK3};stroke-width:1;stroke-dasharray:3 4` }, g);
      D.h('circle', { cx: sx, cy: sy, r: 10, style: `fill:${SUN};stroke:${INK};stroke-width:1` }, g);
      T(g, sx, sy - 16, 'Soleil', 'dg-label', 'middle');
      // orbit plane seen from the pole: a line through the centre, rotated by the node angle (0 = facing the Sun at day 0)
      const a = ang(s.node + LT), dx = Math.cos(a) * R, dy = Math.sin(a) * R;
      D.h('line', { x1: CX - dx, y1: CY - dy, x2: CX + dx, y2: CY + dy, style: `stroke:${s.sso ? 'var(--ok)' : MINE};stroke-width:3;stroke-linecap:round` }, g);
      T(g, CX + dx * 1.08, CY + dy * 1.08, 'plan de l’orbite', 'dg-label', 'middle');
      const lag = ((s.node - s.sunAngle) % 360 + 540) % 360 - 180;
      ctx.readoutHtml(`<span>Dérive du plan : ${D.val(s.rate, 3, '°/jour', 'GLDiagramB.nodalDriftDegPerDay', [h, inc])}</span><span>Le Soleil tourne de ${D.val(s.sunRate, 4, '°/jour', 'GLDiagramB.nodalDriftDegPerDay', [h, M.ssoInclination(h)], { note: '360° en une année tropique' })}</span><span>${s.sso ? 'Héliosynchrone : le plan suit le Soleil.' : `Après ${day} jours, le plan s’est décalé de ${D.fmt(Math.abs(lag), 0)}° par rapport au Soleil.`}</span>`);
      ctx.emit(s);
    }
    draw();
    return { state, set(q) { if (q.inc != null) { inc = q.inc; si.set(inc, true); } draw(); },
      reveal() { if (p.inc === 'sso') { inc = Math.round(M.ssoInclination(h) * 10) / 10; si.set(inc, true); } return D.tween(0, p.days || 365, 2400, v => { day = Math.round(v); sd.set(day, true); draw(); }, u => u); } };
  });

  /* ------------------------------------------------------------------ passTimeline (D3) */
  D.register('passTimeline', (ctx, p) => {
    const h = p.h || 500, days = p.days || 4;
    const all = ['dakar', 'saintlouis', 'ziguinchor', 'tambacounda', 'kedougou', 'matam'].filter(id => M.PLACES[id]);
    let on = (p.stations || ['dakar']).slice();
    const W = 760, H = 230, X0 = 70, X1 = 730;
    const svg = ctx.svgBox(W, H, `Frise de ${days} jours : chaque trait est un passage au-dessus des stations choisies.`);
    const g = D.h('g', {}, svg);
    const wrap = D.h('div', { class: 'dg-control dg-control-choice' }, ctx.controls);
    D.h('span', { class: 'dg-control-label' }, wrap, 'Stations');
    const seg = D.h('div', { class: 'gl-seg dg-seg', role: 'group', 'aria-label': 'Stations' }, wrap);
    all.forEach(id => {
      const b = D.h('button', { type: 'button', 'aria-pressed': String(on.includes(id)) }, seg, M.PLACES[id].name);
      b.addEventListener('click', () => { on = on.includes(id) ? on.filter(x => x !== id) : on.concat(id); if (!on.length) on = [id]; b.setAttribute('aria-pressed', String(on.includes(id))); seg.querySelectorAll('button').forEach((x, i) => x.setAttribute('aria-pressed', String(on.includes(all[i])))); draw(); });
    });
    function state() { const r = B.passesOver(h, on, days); return { stations: on.slice(), passesPerDay: r.passesPerDay, minutesPerDay: r.minutesPerDay, maxGapH: r.maxGapH, passes: r.passes }; }
    function draw() {
      const s = state(); clear(g);
      const Xt = t => X0 + t / (days * 86400) * (X1 - X0);
      D.h('line', { x1: X0, y1: 120, x2: X1, y2: 120, style: `stroke:${INK};stroke-width:1` }, g);
      for (let d = 0; d <= days; d++) { D.h('line', { x1: Xt(d * 86400), y1: 114, x2: Xt(d * 86400), y2: 126, style: `stroke:${INK};stroke-width:1` }, g); if (d < days) T(g, Xt(d * 86400 + 43200), 150, `jour ${d + 1}`, 'dg-caption', 'middle'); }
      let gap = null;
      s.passes.forEach((q, i) => {
        D.h('rect', { x: Xt(q.start), y: 96, width: Math.max(2, Xt(q.end) - Xt(q.start)), height: 22, style: `fill:${INK}` }, g);
        if (i > 0) { const w = q.start - s.passes[i - 1].end; if (!gap || w > gap.w) gap = { w, a: s.passes[i - 1].end, b: q.start }; }
      });
      if (gap) { D.h('rect', { x: Xt(gap.a), y: 128 + 40, width: Xt(gap.b) - Xt(gap.a), height: 6, style: `fill:${MINE}` }, g); T(g, (Xt(gap.a) + Xt(gap.b)) / 2, 196, 'plus longue attente', 'dg-label', 'middle'); }
      ctx.readoutHtml(`<span>Passages par jour : ${D.val(s.passesPerDay, 1, '', 'GLMission.simulatePasses', [{ hKm: h, stations: s.stations, days }])}</span><span>Contact : ${D.val(s.minutesPerDay, 0, 'min/jour', 'GLMission.simulatePasses', [{ hKm: h, stations: s.stations, days }])}</span><span>Plus longue attente : ${D.val(s.maxGapH, 1, 'h', 'GLMission.simulatePasses', [{ hKm: h, stations: s.stations, days }], { note: 'orbite héliosynchrone circulaire, élévation minimale 10°' })}</span>`);
      ctx.emit(s);
    }
    draw();
    return { state, set(q) { if (q.stations) on = q.stations.slice(); draw(); } };
  });

  /* ------------------------------------------------------------------ betaCurve (D6) */
  D.register('betaCurve', (ctx, p) => {
    let h = p.h || 500, beta = p.beta || 0;
    const W = 760, H = 340, X0 = 80, Y0 = 30, PW = 620, PH = 240;
    const svg = ctx.svgBox(W, H, 'Courbe de la part du tour passée dans l’ombre en fonction de l’angle bêta.');
    const g = D.h('g', {}, svg);
    const sb = D.slider(ctx.controls, { label: 'Angle β', min: 0, max: 90, step: 1, value: beta, unit: '°' });
    sb.on(v => { beta = v; draw(); });
    const sh = D.slider(ctx.controls, { label: 'Altitude', min: 300, max: 1000, step: 10, value: h, unit: 'km' });
    sh.on(v => { h = v; draw(); });
    const X = b => X0 + b / 90 * PW, Y = f => Y0 + PH - f / 0.45 * PH;
    function state() { return { h, beta, fraction: P.eclipseFraction(h, beta), betaStar: B.betaStarDeg(h), minutes: B.shadowMinutes(h, beta) }; }
    function draw() {
      const s = state(); clear(g);
      D.h('line', { x1: X0, y1: Y0 + PH, x2: X0 + PW, y2: Y0 + PH, style: `stroke:${INK};stroke-width:1` }, g);
      D.h('line', { x1: X0, y1: Y0, x2: X0, y2: Y0 + PH, style: `stroke:${INK};stroke-width:1` }, g);
      [0, 30, 60, 90].forEach(b => T(g, X(b), Y0 + PH + 20, `${b}°`, 'dg-label-mono', 'middle'));
      T(g, X0 - 10, Y0 - 10, 'part du tour dans l’ombre', 'dg-caption');
      const pts = []; for (let b = 0; b <= 90; b += 0.5) pts.push(D.pt(X(b), Y(P.eclipseFraction(h, b))));
      D.h('polyline', { points: pts.join(' '), fill: 'none', style: `stroke:${INK};stroke-width:2` }, g);
      D.h('line', { x1: X(s.betaStar), y1: Y0, x2: X(s.betaStar), y2: Y0 + PH, style: `stroke:${INK3};stroke-width:1;stroke-dasharray:4 3` }, g);
      T(g, X(s.betaStar) + 6, Y0 + 14, 'β* : plus jamais d’ombre', 'dg-label');
      D.h('circle', { cx: X(s.beta), cy: Y(s.fraction), r: 7, style: `fill:var(--surface);stroke:${MINE};stroke-width:2.5` }, g);
      ctx.readoutHtml(`<span>Ombre : ${D.val(s.fraction * 100, 1, '%', 'GLPhysics.eclipseFraction', [h, beta])}</span><span>Soit ${D.val(s.minutes, 1, 'min par tour', 'GLDiagramB.shadowMinutes', [h, beta])}</span><span>β* : ${D.val(s.betaStar, 1, '°', 'GLDiagramB.betaStarDeg', [h])}</span>`);
      ctx.emit(s);
    }
    draw();
    return { state, set(q) { if (q.beta != null) { beta = q.beta; sb.set(beta, true); } if (q.h) { h = q.h; sh.set(h, true); } draw(); },
      reveal() { return D.tween(beta, 75, 1400, v => { beta = Math.round(v); sb.set(beta, true); draw(); }, u => u); } };
  });
})(window);
