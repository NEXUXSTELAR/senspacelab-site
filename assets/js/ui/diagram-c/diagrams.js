/* SenSpaceLab — diagrams of the Terminale lessons C3, C6, C7, C8 (lot « cours C »), on the GLDiagram API of
 * js/ui/diagram/core.js: register(name, factory(ctx, params) -> { state, set, reveal }).
 * Every number comes from an engine call and carries the mark C (GLMarks), as in diagram-b.
 *   energyWell   C3 : start and target circular orbits, the Hohmann ellipse, and the energy curves Ec, Ep, Em
 *   photoEffect  C6 : photons of one wavelength on a metal; electrons leave only above the threshold
 *   cellTilt     C6 : a solar cell tilted from the Sun line; the power follows cos θ
 *   lcTuner      C7 : an LC circuit with a tuning capacitor and its resonance curve against GaindéSat-1A's frequency
 *   byteJoin     C8 : the bytes of one field of the real frame, read little- or big-endian, signed or not
 * Needs GLDiagram, GLPhysics, GLMission, GLOrbitEnergy, GLPhoton, GLOscillant, GLBases, GLBeacon, GL_BEACON.
 * Classic script, file:// friendly. */
(function (root) {
  'use strict';
  const D = root.GLDiagram;
  if (!D) return;
  const P = root.GLPhysics, OE = root.GLOrbitEnergy, PH = root.GLPhoton, OS = root.GLOscillant, BA = root.GLBases;
  const INK = 'var(--ink)', INK3 = 'var(--ink-3)', LINE = 'var(--line)', ACC = 'var(--accent)', MINE = 'var(--mine)', SUN = 'var(--sun)';
  const clear = g => { while (g.firstChild) g.firstChild.remove(); };
  const T = (g, x, y, text, cls = 'dg-caption', anchor = 'start') => D.h('text', { x, y, class: cls, 'text-anchor': anchor }, g, text);
  const line = (g, x1, y1, x2, y2, style) => D.h('line', { x1, y1, x2, y2, style }, g);

  /* ------------------------------------------------------------------ energyWell (C3) */
  if (OE && P) D.register('energyWell', (ctx, p) => {
    const RE = P.C.R_EARTH, GEO = P.geoAltitude();
    const h1 = p.h1 || 600;
    let h2 = p.h2 || h1;
    const W = 800, H = 380;
    const svg = ctx.svgBox(W, H, 'À gauche, l’orbite de départ, l’orbite d’arrivée et l’ellipse de transfert. À droite, les énergies par kilogramme en fonction de l’altitude.');
    const g = D.h('g', {}, svg);
    const sl = D.slider(ctx.controls, { label: 'Orbite d’arrivée', min: 200, max: 40000, step: 10, value: h2, unit: 'km', log: true });
    sl.on(v => { h2 = v; draw(); });
    // right panel: altitude on a log axis, energy per kilogram on a linear axis
    const X0 = 430, X1 = 780, Y0 = 40, Y1 = 330, EMIN = -66, EMAX = 42;
    const Xh = h => X0 + Math.log(h / 200) / Math.log(40000 / 200) * (X1 - X0);
    const Ye = e => Y0 + (EMAX - e) / (EMAX - EMIN) * (Y1 - Y0);
    function state() {
      const t = OE.hohmann(h1, h2);
      return { h1, h2, em1: OE.specificEnergy(h1), em2: OE.specificEnergy(h2), ec2: OE.specificKinetic(h2), ep2: OE.specificPotential(h2),
        dE: OE.specificEnergy(h2) - OE.specificEnergy(h1), v1: t.v1, v2: t.v2, dv: t.dv, tH: t.tS / 3600, up: h2 >= h1 };
    }
    function draw() {
      const s = state(); clear(g);
      // left: orbits to scale (scale follows the larger orbit)
      const CX = 200, CY = 195, S = 165 / (RE + Math.max(h1, h2));
      const r1 = (RE + h1) * S, r2 = (RE + h2) * S;
      D.h('circle', { cx: CX, cy: CY, r: RE * S, class: 'dg-earth' }, g);
      D.h('circle', { cx: CX, cy: CY, r: r1, style: `fill:none;stroke:${INK};stroke-width:1.5` }, g);
      D.h('circle', { cx: CX, cy: CY, r: r2, style: `fill:none;stroke:${MINE};stroke-width:2;stroke-dasharray:6 4` }, g);
      // transfer: half ellipse from perigee (left, on r1) to apogee (right, on r2), Earth at a focus
      const a = (r1 + r2) / 2, c = (r2 - r1) / 2, b = Math.sqrt(Math.max(0, a * a - c * c));
      const ex = CX + c;  // ellipse centre: focus at the Earth's centre, perigee on the left
      if (Math.abs(r2 - r1) > 1) {
        D.h('path', { d: `M${D.pt(CX - r1, CY)} A${a.toFixed(2)},${b.toFixed(2)} 0 0 1 ${D.pt(ex + a, CY)}`, style: `fill:none;stroke:${ACC};stroke-width:2` }, g);
        D.h('circle', { cx: CX - r1, cy: CY, r: 5, style: `fill:${INK}` }, g);
        D.h('circle', { cx: ex + a, cy: CY, r: 5, style: `fill:${MINE}` }, g);
        T(g, CX - r1 - 8, CY + 20, '1re poussée', 'dg-label', 'end');
        T(g, ex + a + 8, CY + 20, '2e poussée', 'dg-label', 'start');
      }
      T(g, 20, 26, 'À l’échelle', 'dg-caption');
      // right: energy curves
      line(g, X0, Ye(0), X1, Ye(0), `stroke:${INK};stroke-width:1`);
      line(g, X0, Y0, X0, Y1, `stroke:${INK};stroke-width:1`);
      T(g, X0 + 8, Ye(0) - 8, 'E = 0 : libéré de la Terre', 'dg-caption');
      T(g, X0, Y1 + 24, 'altitude, échelle log', 'dg-caption');
      T(g, X0 - 6, Y0 - 12, 'énergie par kilogramme', 'dg-caption');
      const curve = (fn, style) => { const pts = []; for (let h = 200; h <= 40000; h *= 1.05) pts.push(D.pt(Xh(h), Ye(fn(h)))); D.h('polyline', { points: pts.join(' '), fill: 'none', style }, g); };
      curve(OE.specificKinetic, `stroke:${INK3};stroke-width:1.5`);
      curve(OE.specificPotential, `stroke:${INK};stroke-width:1.5`);
      curve(OE.specificEnergy, `stroke:${ACC};stroke-width:2.5`);
      T(g, Xh(300), Ye(OE.specificKinetic(300)) - 10, 'Ec', 'dg-label');
      T(g, Xh(250), Ye(OE.specificPotential(250)) + 18, 'Ep', 'dg-label');
      T(g, Xh(12000), Ye(OE.specificEnergy(12000)) - 12, 'Em', 'dg-label');
      const ya = Ye(s.em1), yb = Ye(s.em2);
      D.h('circle', { cx: Xh(h1), cy: ya, r: 6, style: `fill:${INK}` }, g);
      D.h('circle', { cx: Xh(h2), cy: yb, r: 7, style: `fill:var(--surface);stroke:${MINE};stroke-width:2.5` }, g);
      if (Math.abs(yb - ya) > 6) {
        line(g, Xh(h2) + 16, ya, Xh(h2) + 16, yb, `stroke:${MINE};stroke-width:2`);
        line(g, Xh(h1), ya, Xh(h2) + 16, ya, `stroke:${INK3};stroke-width:1;stroke-dasharray:3 3`);
      }
      const dE = D.val(Math.abs(s.dE), 2, 'MJ/kg', 'GLOrbitEnergy.specificEnergy', [h2], { note: 'différence avec l’orbite de départ' });
      ctx.readoutHtml(`<span>Em au départ : ${D.val(s.em1, 2, 'MJ/kg', 'GLOrbitEnergy.specificEnergy', [h1])}</span><span>Em à l’arrivée : ${D.val(s.em2, 2, 'MJ/kg', 'GLOrbitEnergy.specificEnergy', [Math.round(h2)])}</span>` +
        `<span>${s.up ? 'À fournir' : 'À retirer'} : ${dE}</span><span>Vitesse à l’arrivée : ${D.val(s.v2, 2, 'km/s', 'GLOrbitEnergy.hohmann', [h1, Math.round(h2)], { note: 'champ v2' })}</span>` +
        `<span>Δv des deux poussées : ${D.val(s.dv, 2, 'km/s', 'GLOrbitEnergy.hohmannDv', [h1, Math.round(h2)])}</span>`);
      ctx.emit(s);
    }
    draw();
    return { state, set(q) { if (q.h2) { h2 = q.h2; sl.set(h2, true); } draw(); },
      reveal() { return D.tween(h2, GEO, 1600, v => { h2 = v; sl.set(v, true); draw(); }); } };
  });

  /* ------------------------------------------------------------------ photoEffect (C6) */
  if (PH) D.register('photoEffect', (ctx, p) => {
    const w0 = p.w0 || 2.3;
    let lambda = p.lambda || 650, n = p.n || 4;
    const W = 760, H = 330;
    const svg = ctx.svgBox(W, H, 'Une plaque de métal éclairée par une lumière d’une seule longueur d’onde ; à droite, l’énergie d’un photon comparée au travail d’extraction du métal.');
    const g = D.h('g', {}, svg);
    const sl = D.slider(ctx.controls, { label: 'Longueur d’onde', min: 250, max: 1100, step: 5, value: lambda, unit: 'nm' });
    sl.on(v => { lambda = v; draw(); });
    const sn = D.slider(ctx.controls, { label: 'Intensité (photons dessinés)', min: 1, max: 8, step: 1, value: n });
    sn.on(v => { n = v; draw(); });
    function state() { const eph = PH.photonEnergyEv(lambda); return { lambda, n, w0, eph, ek: PH.kineticMaxEv(lambda, w0), emits: PH.emits(lambda, w0), threshold: PH.thresholdNm(w0), electrons: PH.emits(lambda, w0) ? n : 0 }; }
    function draw() {
      const s = state(); clear(g);
      // metal plate
      D.h('rect', { x: 60, y: 250, width: 360, height: 26, style: `fill:var(--surface-2);stroke:${INK};stroke-width:1.5` }, g);
      T(g, 240, 300, 'métal de l’exemple', 'dg-caption', 'middle');
      // photons: short wave trains whose spacing follows λ, coming down to the plate
      const wl = 6 + s.lambda / 40;
      for (let k = 0; k < s.n; k++) {
        const x0 = 80 + k * (320 / Math.max(1, s.n)), pts = [];
        for (let t = 0; t <= 150; t += 2) pts.push(D.pt(x0 + t * 0.5 + 6 * Math.sin(2 * Math.PI * t / wl), 70 + t));
        D.h('polyline', { points: pts.join(' '), fill: 'none', style: `stroke:${ACC};stroke-width:1.8` }, g);
        if (s.emits) {
          const len = 20 + 60 * Math.min(1, s.ek / 3);
          const ex = x0 + 75, ey = 244;
          line(g, ex, ey, ex + len * 0.6, ey - len, `stroke:${MINE};stroke-width:1.5`);
          D.h('circle', { cx: ex + len * 0.6, cy: ey - len, r: 5, style: `fill:${MINE}` }, g);
        }
      }
      T(g, 60, 40, s.emits ? 'Des électrons sortent du métal.' : 'Aucun électron ne sort, quelle que soit l’intensité.', 'dg-label');
      // energy bars
      const BX = 520, BY = 270, KS = 50;   // 50 px per eV
      line(g, BX - 20, BY, BX + 200, BY, `stroke:${INK};stroke-width:1`);
      const hp = Math.min(220, s.eph * KS);
      D.h('rect', { x: BX, y: BY - hp, width: 60, height: hp, style: `fill:${ACC}` }, g);
      T(g, BX + 30, BY + 20, 'photon', 'dg-caption', 'middle');
      const hw = w0 * KS;
      D.h('rect', { x: BX + 110, y: BY - hw, width: 60, height: hw, style: `fill:var(--surface-2);stroke:${INK};stroke-width:1.5` }, g);
      T(g, BX + 140, BY + 20, 'W₀', 'dg-caption', 'middle');
      line(g, BX - 10, BY - hw, BX + 180, BY - hw, `stroke:${INK};stroke-width:1;stroke-dasharray:4 3`);
      T(g, BX - 20, 40, 'énergie en électronvolts', 'dg-caption');
      ctx.readoutHtml(`<span>Énergie d’un photon : ${D.val(s.eph, 2, 'eV', 'GLPhoton.photonEnergyEv', [lambda])}</span><span>Travail d’extraction : ${D.val(w0, 2, 'eV', 'GLPhoton.thresholdNm', [w0], { note: 'donnée de l’exemple' })}</span>` +
        `<span>Seuil : ${D.val(s.threshold, 0, 'nm', 'GLPhoton.thresholdNm', [w0])}</span><span>Énergie cinétique maximale : ${D.val(s.ek, 2, 'eV', 'GLPhoton.kineticMaxEv', [lambda, w0])}</span>`);
      ctx.emit(s);
    }
    draw();
    return { state, set(q) { if (q.lambda) { lambda = q.lambda; sl.set(lambda, true); } if (q.n) { n = q.n; sn.set(n, true); } draw(); },
      reveal() { return D.tween(lambda, 400, 1600, v => { lambda = Math.round(v / 5) * 5; sl.set(lambda, true); draw(); }, u => u); } };
  });

  /* ------------------------------------------------------------------ cellTilt (C6) */
  if (PH) D.register('cellTilt', (ctx, p) => {
    let angle = p.angle == null ? 50 : p.angle;
    const nCells = p.n || 1;
    const W = 760, H = 300, CX = 330, CY = 150, L = 100;
    const svg = ctx.svgBox(W, H, 'Une cellule solaire inclinée dans la lumière du Soleil ; la lumière interceptée suit le cosinus de l’angle.');
    const g = D.h('g', {}, svg);
    const sl = D.slider(ctx.controls, { label: 'Angle avec la direction du Soleil', min: 0, max: 90, step: 1, value: angle, unit: '°' });
    sl.on(v => { angle = v; draw(); });
    function state() { return { angle, factor: PH.tiltFactor(angle), p: PH.cellPowerW(nCells, angle), p0: PH.cellPowerW(nCells, 0), n: nCells }; }
    function draw() {
      const s = state(); clear(g);
      D.h('circle', { cx: 50, cy: CY, r: 22, style: `fill:${SUN};stroke:${INK};stroke-width:1` }, g);
      T(g, 50, CY + 44, 'Soleil', 'dg-label', 'middle');
      // the cell: a segment through (CX, CY), normal tilted by angle from the Sun line
      const a = angle * Math.PI / 180, dx = Math.sin(a) * L, dy = Math.cos(a) * L;
      const half = Math.abs(dy);   // projected half height seen by the light
      for (let y = CY - L; y <= CY + L; y += 20) {
        const hit = Math.abs(y - CY) <= half + 0.01;
        line(g, 90, y, hit ? CX + dx * (y - CY) / (dy || 1e-9) : CX + L + 40, y, `stroke:${hit ? SUN : LINE};stroke-width:${hit ? 2 : 1}`);
      }
      line(g, CX - dx, CY - dy, CX + dx, CY + dy, `stroke:${INK};stroke-width:6;stroke-linecap:round`);
      // normal
      line(g, CX, CY, CX - Math.cos(a) * 70, CY + Math.sin(a) * 70, `stroke:${MINE};stroke-width:1.5;stroke-dasharray:4 3`);
      T(g, CX - Math.cos(a) * 76, CY + Math.sin(a) * 76 + 16, 'normale', 'dg-caption', 'end');
      // bar of power
      const BX = 560, BY = 250, BH = 180;
      D.h('rect', { x: BX, y: BY - BH, width: 60, height: BH, style: `fill:none;stroke:${INK};stroke-width:1` }, g);
      D.h('rect', { x: BX, y: BY - BH * s.factor, width: 60, height: BH * s.factor, style: `fill:${ACC}` }, g);
      T(g, BX + 30, BY + 22, 'puissance', 'dg-caption', 'middle');
      ctx.readoutHtml(`<span>cos θ : ${D.val(s.factor, 2, '', 'GLPhoton.tiltFactor', [angle])}</span><span>Puissance électrique : ${D.val(s.p, 2, 'W', 'GLPhoton.cellPowerW', [nCells, angle], { note: 'cellule du site, au-dessus de l’atmosphère' })}</span><span>Face au Soleil : ${D.val(s.p0, 2, 'W', 'GLPhoton.cellPowerW', [nCells, 0])}</span>`);
      ctx.emit(s);
    }
    draw();
    return { state, set(q) { if (q.angle != null) { angle = q.angle; sl.set(angle, true); } draw(); },
      reveal() { return D.tween(angle, 0, 1200, v => { angle = Math.round(v); sl.set(angle, true); draw(); }); } };
  });

  /* ------------------------------------------------------------------ lcTuner (C7) */
  if (OS) D.register('lcTuner', (ctx, p) => {
    const L = p.L || 10, target = p.target || 401.8;
    let C = p.C || 25, Q = p.Q || 100;
    const FMIN = 250, FMAX = 600;
    const W = 800, H = 360;
    const svg = ctx.svgBox(W, H, 'Un circuit oscillant relié à une antenne, et sa courbe de résonance comparée à la fréquence de GaindéSat-1A.');
    const g = D.h('g', {}, svg);
    const sc = D.slider(ctx.controls, { label: 'Condensateur d’accord', min: 5, max: 40, step: 0.1, value: C, digits: 1, unit: 'pF' });
    sc.on(v => { C = v; draw(); });
    const sq = D.choice(ctx.controls, 'Résistance du circuit', [[20, 'Forte'], [100, 'Faible']], Q, v => { Q = v; draw(); });
    function state() {
      const f0 = OS.resonanceMHz(L, C);
      return { L, C, Q, f0, target, bw: OS.bandwidthFromQ(f0, Q), resp: OS.response(target, f0, Q), tuned: OS.inBand(target, f0, Q), cTuned: OS.tuneCapPf(target, L) };
    }
    const X0 = 330, X1 = 780, Y0 = 50, Y1 = 290;
    const Xf = f => X0 + (f - FMIN) / (FMAX - FMIN) * (X1 - X0);
    const Yr = r => Y1 - r * (Y1 - Y0);
    function draw() {
      const s = state(); clear(g);
      // circuit: antenna, coil and capacitor in parallel, ground
      const ax = 70, top = 70, bot = 280, cl = 70, cr = 210;
      line(g, ax, 30, ax, top, `stroke:${INK};stroke-width:2`);
      line(g, ax - 16, 30, ax + 16, 30, `stroke:${INK};stroke-width:2`);
      T(g, ax + 22, 36, 'antenne', 'dg-caption');
      line(g, cl, top, cr, top, `stroke:${INK};stroke-width:1.5`); line(g, cl, bot, cr, bot, `stroke:${INK};stroke-width:1.5`);
      // coil (left branch)
      line(g, cl, top, cl, 130, `stroke:${INK};stroke-width:1.5`); line(g, cl, 220, cl, bot, `stroke:${INK};stroke-width:1.5`);
      let d = `M${cl},130`; for (let k = 0; k < 6; k++) d += ` a12,7.5 0 0 1 0,15`;
      D.h('path', { d, style: `fill:none;stroke:${INK};stroke-width:1.8` }, g);
      T(g, cl - 18, 180, 'L', 'dg-label', 'end');
      // tuning capacitor (right branch), plates and arrow
      line(g, cr, top, cr, 168, `stroke:${INK};stroke-width:1.5`); line(g, cr, 182, cr, bot, `stroke:${INK};stroke-width:1.5`);
      line(g, cr - 22, 168, cr + 22, 168, `stroke:${MINE};stroke-width:3`); line(g, cr - 22, 182, cr + 22, 182, `stroke:${MINE};stroke-width:3`);
      line(g, cr - 26, 200, cr + 26, 150, `stroke:${MINE};stroke-width:1.5`);
      T(g, cr + 30, 180, 'C', 'dg-label');
      line(g, (cl + cr) / 2, bot, (cl + cr) / 2, bot + 18, `stroke:${INK};stroke-width:1.5`);
      line(g, (cl + cr) / 2 - 16, bot + 18, (cl + cr) / 2 + 16, bot + 18, `stroke:${INK};stroke-width:2`);
      // resonance curve
      line(g, X0, Y1, X1, Y1, `stroke:${INK};stroke-width:1`); line(g, X0, Y0, X0, Y1, `stroke:${INK};stroke-width:1`);
      [300, 400, 500, 600].forEach(f => { line(g, Xf(f), Y1, Xf(f), Y1 + 6, `stroke:${INK};stroke-width:1`); T(g, Xf(f), Y1 + 22, String(f), 'dg-label-mono', 'middle'); });
      T(g, X1, Y1 + 44, 'fréquence (MHz)', 'dg-caption', 'end');
      T(g, X0 - 4, Y0 - 16, 'courant dans le circuit (1 à la résonance)', 'dg-caption');
      const pts = []; for (let f = FMIN; f <= FMAX; f += 0.5) pts.push(D.pt(Xf(f), Yr(OS.response(f, s.f0, Q))));
      D.h('polyline', { points: pts.join(' '), fill: 'none', style: `stroke:${ACC};stroke-width:2` }, g);
      line(g, Xf(target), Y0, Xf(target), Y1, `stroke:${s.tuned ? 'var(--ok)' : MINE};stroke-width:2;stroke-dasharray:5 4`);
      T(g, Xf(target) + 8, (Y0 + Y1) / 2, 'GaindéSat-1A', 'dg-label');
      D.h('circle', { cx: Xf(target), cy: Yr(s.resp), r: 6, style: `fill:var(--surface);stroke:${MINE};stroke-width:2.5` }, g);
      T(g, X0, Y1 + 44, s.tuned ? 'accordé : le message passe' : 'pas accordé', 'dg-label');
      ctx.readoutHtml(`<span>Fréquence propre : ${D.val(s.f0, 1, 'MHz', 'GLOscillant.resonanceMHz', [L, Math.round(C * 10) / 10])}</span><span>Bande passante : ${D.val(s.bw, 1, 'MHz', 'GLOscillant.bandwidthFromQ', [Math.round(s.f0 * 10) / 10, Q])}</span>` +
        `<span>Courant à la fréquence de 1A : ${D.val(s.resp * 100, 0, '%', 'GLOscillant.response', [target, Math.round(s.f0 * 10) / 10, Q], { note: 'en part du courant à la résonance' })}</span>`);
      ctx.emit(s);
    }
    draw();
    return { state, set(q) { if (q.C) { C = q.C; sc.set(C, true); } if (q.Q) { Q = q.Q; sq.set(Q); } draw(); },
      reveal() { const c = OS.tuneCapPf(target, L); return D.tween(C, c, 1400, v => { C = v; sc.set(v, true); draw(); }); } };
  });

  /* ------------------------------------------------------------------ byteJoin (C8) */
  if (BA && root.GLBeacon && root.GL_BEACON) D.register('byteJoin', (ctx, p) => {
    const B = root.GLBeacon, bytes = B.parseHex(root.GL_BEACON.hex);
    const FIELDS = { ttc_resets: 'Redémarrages de la radio', timestamp: 'Horodatage de la trame', temp_z_minus: 'Température face −Z' };
    let key = FIELDS[p.field] ? p.field : 'ttc_resets', order = p.order === 'le' ? 'le' : 'be';
    const W = 800, H = 256;   // wide and short: the lesson frame caps the height on phones
    const svg = ctx.svgBox(W, H, 'Les octets d’un champ de la vraie trame de GaindéSat-1A, en hexadécimal, en binaire et en décimal, et le nombre qu’ils forment.');
    const g = D.h('g', {}, svg);
    const sf = D.choice(ctx.controls, 'Champ', Object.keys(FIELDS).map(k => [k, FIELDS[k]]), key, v => { key = v; draw(); });
    const so = D.choice(ctx.controls, 'Ordre de lecture', [['le', 'Petit-boutiste'], ['be', 'Gros-boutiste']], order, v => { order = v; draw(); });
    const fieldOf = k => B.FIELDS.find(f => f.key === k);
    function state() {
      const f = fieldOf(key), raw = order === 'le' ? BA.uintLE(bytes, f.start, f.size) : BA.uintBE(bytes, f.start, f.size);
      const value = f.signed ? BA.toSigned(raw, 8 * f.size) : raw;
      return { key, order, start: f.start, size: f.size, signed: !!f.signed, bytes: bytes.slice(f.start, f.start + f.size), raw, value, native: order === 'le' };
    }
    const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
    const frDate = ms => { const d = new Date(ms); return d.getUTCDate() + (d.getUTCDate() === 1 ? 'er' : '') + ' ' + MOIS[d.getUTCMonth()] + ' ' + d.getUTCFullYear(); };
    function draw() {
      const s = state(); clear(g);
      const bw = 180, gap = 20, x0 = (W - s.size * bw - (s.size - 1) * gap) / 2;
      s.bytes.forEach((b, k) => {
        const x = x0 + k * (bw + gap), cx = x + bw / 2, pos = s.order === 'le' ? k : s.size - 1 - k;
        T(g, cx, 28, 'n° ' + (s.start + k), 'dg-label-mono', 'middle');
        D.h('rect', { x, y: 40, width: bw, height: 34, rx: 3, style: `fill:var(--surface);stroke:${INK};stroke-width:1.2` }, g);
        T(g, cx, 63, '0x' + BA.toBase(b, 16).padStart(2, '0').toUpperCase(), 'dg-byte-t', 'middle');
        T(g, cx, 102, BA.toBase(b, 2).padStart(8, '0'), 'dg-byte-t', 'middle');
        T(g, cx, 130, '= ' + b, 'dg-label', 'middle');
        T(g, cx, 156, pos === 0 ? 'poids 1' : 'poids 256' + (pos === 2 ? '²' : pos === 3 ? '³' : ''), 'dg-caption', 'middle');
      });
      const yN = 194;
      if (s.size === 2) T(g, W / 2, yN, 'N = ' + s.bytes.map((b, k) => ((s.order === 'le' ? k : 1 - k) ? b + ' × 256' : String(b))).join(' + ') + ' = ' + D.fmt(s.raw, 0), 'dg-label-mono', 'middle');
      else if (s.size > 2) T(g, W / 2, yN, 'N = ' + D.fmt(s.raw, 0), 'dg-label-mono', 'middle');
      else T(g, W / 2, yN, s.signed && s.raw >= 128 ? `signé : ${s.raw} − 256 = ${s.value}` : 'valeur : ' + s.value, 'dg-label-mono', 'middle');
      const ok = s.size === 1 ? true : s.native;
      D.h('rect', { x: 20, y: 210, width: W - 40, height: 38, rx: 4, class: 'dg-verdict', 'data-ok': String(ok) }, g);
      T(g, W / 2, 235, s.size === 1 ? 'Un seul octet : l’ordre ne compte pas.' : ok ? 'Ordre du format de la trame.' : 'Pas l’ordre du format : nombre faux.', 'dg-verdict-text', 'middle');
      let shown;
      if (key === 'timestamp') shown = `<span>Secondes depuis le 1er janvier 1970 : ${D.val(s.raw, 0, '', order === 'le' ? 'GLBases.uintLE' : 'GLBases.uintBE', ['GL_BEACON', s.start, s.size])}, soit le ${D.esc(frDate(s.raw * 1000))}</span>`;
      else if (key === 'temp_z_minus') shown = `<span>Température : ${D.val(s.value, 0, '°C', 'GLBases.toSigned', [s.raw, 8], { note: 'complément à deux sur 8 bits' })}</span>`;
      else shown = `<span>Compteur : ${D.val(s.value, 0, '', order === 'le' ? 'GLBases.uintLE' : 'GLBases.uintBE', ['GL_BEACON', s.start, s.size])}</span>`;
      ctx.readoutHtml(`<span>${D.esc(FIELDS[key])}, ${s.size} octet${s.size > 1 ? 's' : ''}</span>${shown}`);
      ctx.emit(s);
    }
    draw();
    return { state, set(q) { if (q.field && FIELDS[q.field]) { key = q.field; sf.set(key); } if (q.order) { order = q.order; so.set(order); } draw(); },
      reveal() { order = 'le'; so.set('le'); draw(); } };
  });
})(window);
