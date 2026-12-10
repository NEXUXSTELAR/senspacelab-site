/* SenSpaceLab v7 — diagrams of the lessons D9 D10 D11 D13 (data/cours-d2.js), on the GLDiagram API of
 * js/ui/diagram/core.js: register(name, factory(ctx, params) -> { state, set, reveal }).
 * Every number comes from an engine call and carries the mark C; hypotheses are written as such (H).
 *   bitStream       D9  : bits of the real GaindéSat-1A frame as sent (LSB first), bit stuffing, NRZI levels, FCS
 *   thermalNode     D10 : one node in sunlight and shadow, absorptivity and emissivity, one orbit, faces of 1A
 *   tumble          D11 : B-dot detumbling, rotation rate against time
 *   pointingGround  D11 : a pointing error seen on the ground, against the swath of the camera
 *   waterMask       D13 : from the NASA image to the water mask and the area of the lac de Guiers, with its uncertainty
 * Needs GLDiagram, GLPhysics, GLMission, GLBeacon, GL_BEACON, GLAx25, GLThermal, GLNoeud, GLAdcs, GLPointage,
 * GLMesure, GLImageChain, GL_ENQ_PIX, GL_EO (each diagram checks only what it uses). Classic script, file:// friendly. */
(function (root) {
  'use strict';
  const D = root.GLDiagram;
  if (!D) return;
  const INK = 'var(--ink)', INK3 = 'var(--ink-3)', LINE = 'var(--line)', ACC = 'var(--accent)', MINE = 'var(--mine)', SUN = 'var(--sun)';
  const clear = g => { while (g.firstChild) g.firstChild.remove(); };
  const T = (g, x, y, text, cls = 'dg-caption', anchor = 'start') => D.h('text', { x, y, class: cls, 'text-anchor': anchor }, g, text);
  const hex2 = b => (b < 16 ? '0' : '') + b.toString(16).toUpperCase();
  const unavailable = (ctx, what) => { ctx.readoutHtml(`<span>Schéma indisponible : ${D.esc(what)} n’est pas chargé.</span>`); return { state: () => ({}) }; };

  /* ------------------------------------------------------------------ bitStream (D9) */
  D.register('bitStream', (ctx, p) => {
    const A = root.GLAx25, B = root.GLBeacon, F = root.GL_BEACON;
    if (!A || !B || !F) return unavailable(ctx, 'le moteur AX.25');
    const real = B.parseHex(F.hex);
    let mine = real.slice(), index = p.index == null ? 0 : p.index;
    const narrow = (root.innerWidth || 1024) < 600;            // on a phone: one octet at a time, larger cells
    const N = real.length + 2, SPAN = narrow ? 1 : 3;          // octets of the frame + 2 of FCS ; window of SPAN octets
    const W = narrow ? 420 : 780, H = 236, X0 = 20, CW = narrow ? 40 : 26;
    const svg = ctx.svgBox(W, H, 'Les bits de la vraie trame de GaindéSat-1A dans l’ordre d’émission, les bits de bourrage et le signal NRZI.');
    const g = D.h('g', {}, svg);
    const sl = D.slider(ctx.controls, { label: 'Octet n°', min: 0, max: N - SPAN, step: 1, value: index, digits: 0 });
    sl.on(v => { index = v; draw(); });
    const reset = D.h('button', { type: 'button', class: 'btn btn-sm btn-line' }, ctx.controls, 'Revenir à la vraie trame');
    reset.addEventListener('click', () => { mine = real.slice(); draw(); });
    let last = null;
    function trace() {
      const t = A.frameTrace(mine), pos = new Map();
      // position of each data bit inside its octet (0 = least significant, sent first)
      t.bits.forEach(b => { if (b.byte < 0 || b.inserted) return; const k = pos.get(b.byte) || 0; b.k = k; pos.set(b.byte, k + 1); });
      const levels = A.nrziEncode(t.bits.map(b => b.bit), 1);
      t.bits.forEach((b, i) => { b.level = levels[i]; });
      return t;
    }
    function state() {
      const t = last || trace();
      const win = t.bits.filter(b => b.byte >= index && b.byte < index + SPAN);
      return { index, stuffedHere: win.some(b => b.inserted), stuffedTotal: t.stuffed, txBits: t.txBits, nBytes: t.bytes.length,
        fcs: t.fcs, modified: mine.some((x, i) => x !== real[i]), fcsOk: t.fcs === A.crc16x25(real) };
    }
    function draw() {
      last = trace(); const t = last; clear(g);
      const win = [];
      if (index === 0) t.bits.slice(0, 8).forEach(b => win.push(b));            // the opening flag
      t.bits.forEach(b => { if (b.byte >= index && b.byte < index + SPAN) win.push(b); });
      const n = win.length, cw = Math.min(CW, (W - 2 * X0) / Math.max(1, n));
      // octet labels
      let start = 0;
      while (start < n) {
        let end = start; while (end + 1 < n && win[end + 1].byte === win[start].byte) end++;
        const by = win[start].byte, x = X0 + start * cw, w = (end - start + 1) * cw;
        const lab = by < 0 ? 'drapeau 7E' : by >= mine.length ? 'FCS' : 'octet ' + by + ' = 0x' + hex2(mine[by]);
        D.h('line', { x1: x + 2, y1: 52, x2: x + w - 2, y2: 52, style: `stroke:${INK3};stroke-width:1` }, g);
        T(g, x + w / 2, 44, lab, 'dg-label-mono', 'middle');
        start = end + 1;
      }
      T(g, X0, 20, 'Ordre d’émission : bit de poids faible en premier. Touche un bit pour l’inverser.');
      // bits
      win.forEach((b, i) => {
        const x = X0 + i * cw;
        const cell = D.h('g', { class: 'dg-grab', 'data-bit': i }, g);
        D.h('rect', { x: x + 1, y: 62, width: cw - 2, height: 34, rx: 3, class: b.inserted ? '' : (b.bit ? 'dg-bit-on' : 'dg-bit-off'), style: b.inserted ? `fill:${MINE};stroke:${MINE}` : '' }, cell);
        D.h('text', { x: x + cw / 2, y: 85, 'text-anchor': 'middle', class: 'dg-bit-t', style: b.inserted || b.bit ? 'fill:var(--surface)' : '' }, cell, String(b.bit));
        if (b.byte >= 0 && b.byte < mine.length && !b.inserted) cell.addEventListener('click', () => { mine = mine.slice(); mine[b.byte] ^= 1 << b.k; draw(); });
      });
      win.forEach((b, i) => { if (b.inserted) T(g, X0 + i * cw + cw / 2, 114, '0 ajouté', 'dg-label', 'middle'); });
      // NRZI levels
      const yHi = 132, yLo = 166;
      let d = '';
      win.forEach((b, i) => { const x = X0 + i * cw, y = b.level ? yHi : yLo; d += (i ? `L${D.pt(x, y)}` : `M${D.pt(x, y)}`) + `L${D.pt(x + cw, y)}`; });
      D.h('path', { d, style: `fill:none;stroke:${ACC};stroke-width:2` }, g);
      T(g, X0, 192, 'Signal NRZI : un 0 change le niveau, un 1 le garde.');
      const s = state();
      T(g, X0, 222, s.modified ? (s.fcsOk ? 'Trame modifiée, FCS inchangé.' : 'Trame modifiée : le FCS ne correspond plus, la station rejette la trame.') : 'Trame reçue le 23 août 2025 (SatNOGS, observation 12246473).', s.modified && !s.fcsOk ? 'dg-label' : 'dg-caption');
      ctx.readoutHtml(`<span>Bits de bourrage dans toute la trame : ${D.val(s.stuffedTotal, 0, '', 'GLAx25.frameStats', ['GL_BEACON.hex'], { note: 'champ stuffed' })}</span>`
        + `<span>Bits émis, drapeaux et FCS compris : ${D.val(s.txBits, 0, '', 'GLAx25.frameStats', ['GL_BEACON.hex'], { note: 'champ txBits' })}</span>`
        + `<span>FCS : 0x${hex2(s.fcs >> 8)}${hex2(s.fcs & 0xff)}${s.modified ? ' (recalculé sur la trame modifiée)' : ''}</span>`);
      ctx.emit(s);
    }
    draw();
    return { state, set(q) { if (q.index != null) { index = q.index; sl.set(index, true); draw(); } },
      reveal() {
        const t = A.frameTrace(real), first = t.bits.find(b => b.inserted && b.byte >= 0);
        const to = first ? Math.max(0, Math.min(N - SPAN, first.byte - (narrow ? 0 : 1))) : index;
        mine = real.slice();
        return D.tween(index, to, 1200, v => { index = Math.round(v); sl.set(index, true); draw(); }, u => u);
      } };
  });

  /* ------------------------------------------------------------------ thermalNode (D10) */
  D.register('thermalNode', (ctx, p) => {
    const Nd = root.GLNoeud, Th = root.GLThermal, P = root.GLPhysics;
    if (!Nd || !Th || !root.GLEnergie) return unavailable(ctx, 'le moteur thermique');
    const h = p.h || 500, q = p.q == null ? 1 : p.q;
    let alpha = p.alpha || 0.9, eps = p.eps || 0.85, shown = 1;
    const W = 780, H = 380, PX = 350, PY = 30, PW = 400, PH = 290, TMIN = -120, TMAX = 120;
    const svg = ctx.svgBox(W, H, 'Un CubeSat vu comme un seul nœud : flux reçus et rayonnés, et sa température sur un tour d’orbite.');
    const g = D.h('g', {}, svg);
    const sa = D.slider(ctx.controls, { label: 'Absorptivité α', min: 0.05, max: 1, step: 0.01, value: alpha, digits: 2 });
    const se = D.slider(ctx.controls, { label: 'Émissivité ε', min: 0.05, max: 1, step: 0.01, value: eps, digits: 2 });
    sa.on(v => { alpha = v; draw(); }); se.on(v => { eps = v; draw(); });
    const faces = root.GL_BEACON ? Nd.faces(root.GL_BEACON.hex) : null;
    const Y = c => PY + PH - (Math.max(TMIN, Math.min(TMAX, c)) - TMIN) / (TMAX - TMIN) * PH;
    function state() {
      const hot = Nd.equilibriumC(h, alpha, eps, q, 'hot'), cold = Nd.equilibriumC(h, alpha, eps, q, 'cold'), o = Nd.orbitC(h, alpha, eps, q, 0, 4);
      return { alpha, eps, hotC: hot, coldC: cold, minC: o.minC, maxC: o.maxC, meanC: o.meanC, orbit: o };
    }
    function arrow(x1, y1, x2, y2, w, color, label, lx, ly) {
      D.h('line', { x1, y1, x2, y2, style: `stroke:${color};stroke-width:${Math.max(1, w).toFixed(1)};stroke-linecap:round` }, g);
      const a = Math.atan2(y2 - y1, x2 - x1), s = 9;
      D.h('path', { d: `M${D.pt(x2, y2)}L${D.pt(x2 - s * Math.cos(a - 0.45), y2 - s * Math.sin(a - 0.45))}L${D.pt(x2 - s * Math.cos(a + 0.45), y2 - s * Math.sin(a + 0.45))}Z`, style: `fill:${color}` }, g);
      if (label) T(g, lx, ly, label, 'dg-caption', 'middle');
    }
    function draw() {
      const s = state(); clear(g);
      // the node and its fluxes (widths ~ powers in sunlight)
      const qi = Nd.heatInW(h, alpha, eps, q, 1), out = Nd.radiatedW(eps, s.hotC), k = 10 / Math.max(qi.sun, qi.albedo + qi.ir, out);   // widest arrow: 10 units
      D.h('rect', { x: 120, y: 150, width: 80, height: 80, class: 'dg-ink-box-fill' }, g);
      T(g, 160, 196, 'nœud', 'dg-label', 'middle');
      D.h('circle', { cx: 40, cy: 60, r: 18, class: 'dg-sun' }, g);
      arrow(60, 76, 118, 148, qi.sun * k, SUN, 'Soleil', 70, 128);
      arrow(160, 330, 160, 234, (qi.albedo + qi.ir) * k, ACC, 'Terre : albédo et infrarouge', 160, 354);
      arrow(202, 190, 262, 190, out * k, MINE, 'rayonné', 232, 178);
      T(g, 20, 20, 'Épaisseur des flèches : puissances au soleil');
      // plot: one orbit (last of four simulated), equilibria, shadow
      D.h('rect', { x: PX, y: PY, width: PW, height: PH, class: 'dg-ink-box' }, g);
      const o = s.orbit, X = t => PX + t / o.periodMin * PW;
      const lit = Th.orbitSunlitFn(h, 0), per = o.periodMin * 60;
      let a0 = null;
      for (let i = 0; i <= 200; i++) { const t = i / 200 * per, dark = !lit(t); if (dark && a0 == null) a0 = t; if ((!dark || i === 200) && a0 != null) { D.h('rect', { x: X(a0 / 60), y: PY, width: X(t / 60) - X(a0 / 60), height: PH, style: `fill:${INK3};opacity:0.12` }, g); a0 = null; } }
      T(g, X(per / 120), PY + PH - 8, 'ombre', 'dg-caption', 'middle');
      [TMIN, -60, 0, 60, TMAX].forEach(c => { D.h('line', { x1: PX, y1: Y(c), x2: PX + PW, y2: Y(c), class: 'dg-grid' }, g); T(g, PX - 6, Y(c) + 4, (c > 0 ? '+' : c < 0 ? '−' : '') + Math.abs(c) + ' °C', 'dg-label-mono', 'end'); });
      D.h('line', { x1: PX, y1: Y(s.hotC), x2: PX + PW, y2: Y(s.hotC), class: 'dg-dash' }, g); T(g, PX + PW - 4, Y(s.hotC) - 5, 'équilibre au soleil', 'dg-caption', 'end');
      D.h('line', { x1: PX, y1: Y(s.coldC), x2: PX + PW, y2: Y(s.coldC), class: 'dg-dash' }, g); T(g, PX + PW - 4, Y(s.coldC) + 15, 'équilibre dans l’ombre', 'dg-caption', 'end');
      const pts = o.samples.filter((x, i) => i / o.samples.length <= shown).map(x => D.pt(X(x.tMin), Y(x.C)));
      if (pts.length > 1) D.h('polyline', { points: pts.join(' '), class: 'dg-curve' }, g);
      if (faces) {
        Object.values(faces).forEach(c => D.h('line', { x1: PX + PW + 4, y1: Y(c), x2: PX + PW + 16, y2: Y(c), style: `stroke:${MINE};stroke-width:2` }, g));
        T(g, PX + PW + 20, Y(Math.max(...Object.values(faces))) - 6, 'faces de 1A', 'dg-label', 'end');
      }
      T(g, PX, PY + PH + 22, 'un tour d’orbite, β = 0 (hypothèses H : 1U de 1 kg, aluminium, ' + D.fmt(q, 1) + ' W dissipé)');
      ctx.readoutHtml(`<span>Équilibre au soleil : ${D.val(s.hotC, 1, '°C', 'GLNoeud.equilibriumC', [h, alpha, eps, q, 'hot'])}</span>`
        + `<span>Équilibre dans l’ombre : ${D.val(s.coldC, 1, '°C', 'GLNoeud.equilibriumC', [h, alpha, eps, q, 'cold'])}</span>`
        + `<span>Sur l’orbite : de ${D.val(s.minC, 1, '°C', 'GLNoeud.orbitC', [h, alpha, eps, q, 0, 4], { note: 'champ minC' })} à ${D.val(s.maxC, 1, '°C', 'GLNoeud.orbitC', [h, alpha, eps, q, 0, 4], { note: 'champ maxC' })}</span>`
        + (faces ? `<span>Faces mesurées le 23/08/2025 : de ${D.val(Math.min(...Object.values(faces)), 0, '°C', 'GLNoeud.faceRange', ['GL_BEACON.hex'], { note: 'champ min' })} à ${D.val(Math.max(...Object.values(faces)), 0, '°C', 'GLNoeud.faceRange', ['GL_BEACON.hex'], { note: 'champ max' })}</span>` : ''));
      const out2 = Object.assign({}, s); delete out2.orbit; ctx.emit(out2);
    }
    draw();
    return { state() { const s = state(); delete s.orbit; return s; },
      set(v) { if (v.alpha) { alpha = v.alpha; sa.set(alpha, true); } if (v.eps) { eps = v.eps; se.set(eps, true); } draw(); },
      reveal() { return D.tween(0, 1, 1600, v => { shown = v; draw(); }, u => u); } };
  });

  /* ------------------------------------------------------------------ tumble (D11) */
  D.register('tumble', (ctx, p) => {
    const Pt = root.GLPointage, A = root.GLAdcs;
    if (!Pt || !A) return unavailable(ctx, 'le moteur d’attitude');
    const h = p.h || 500, w0 = Pt.H.omega0DegS, tau = Pt.bdotTauS(h), TMAXH = 12;
    let on = !!p.on, tH = p.t || 0;
    const W = 780, H = 340, PX = 330, PY = 30, PW = 420, PH = 250;
    const svg = ctx.svgBox(W, H, 'Un CubeSat qui tourne sur lui-même et sa vitesse de rotation au fil des heures, avec ou sans freinage B-dot.');
    const g = D.h('g', {}, svg);
    const ch = D.choice(ctx.controls, 'Freinage B-dot', [[false, 'Arrêté'], [true, 'Actif']], on, v => { on = v; draw(); });
    const sl = D.slider(ctx.controls, { label: 'Temps écoulé', min: 0, max: TMAXH, step: 0.1, value: tH, digits: 1, unit: 'h' });
    sl.on(v => { tH = v; draw(); });
    const rate = t => Pt.bdotRate(w0, t * 3600, tau, on);
    function state() { return { on, tH, omega: rate(tH), tauH: tau / 3600, omega0: w0 }; }
    function draw() {
      const s = state(); clear(g);
      // the cube, tilted, with an arc whose length follows the rotation rate
      const cx = 150, cy = 160, ang = (tH * 37) % 90;
      D.h('rect', { x: cx - 45, y: cy - 45, width: 90, height: 90, transform: `rotate(${ang.toFixed(1)} ${cx} ${cy})`, class: 'dg-ink-box-fill' }, g);
      D.h('line', { x1: cx - 45, y1: cy, x2: cx + 45, y2: cy, transform: `rotate(${ang.toFixed(1)} ${cx} ${cy})`, class: 'dg-thin' }, g);
      const span = Math.max(4, 300 * s.omega / w0);
      D.h('path', { d: D.arcPath(cx, cy, 85, 20, 20 + span), class: 'dg-orbit-mine' }, g);
      T(g, cx, cy + 120, s.omega / w0 > 0.05 ? 'le satellite tourne' : 'rotation presque arrêtée', 'dg-label', 'middle');
      T(g, 20, 330, 'Hypothèses H : 1U, rotation de départ et gain du B-dot choisis');
      // plot of the rate
      D.h('rect', { x: PX, y: PY, width: PW, height: PH, class: 'dg-ink-box' }, g);
      const X = t => PX + t / TMAXH * PW, Y = w => PY + PH - w / w0 * (PH - 10);
      const curve = flag => { const pts = []; for (let i = 0; i <= 120; i++) { const t = i / 120 * TMAXH; pts.push(D.pt(X(t), Y(Pt.bdotRate(w0, t * 3600, tau, flag)))); } return pts.join(' '); };
      D.h('polyline', { points: curve(false), class: 'dg-dash' }, g);
      D.h('polyline', { points: curve(true), class: on ? 'dg-curve' : 'dg-thin' }, g);
      T(g, PX + PW - 6, Y(w0) + 18, 'sans freinage', 'dg-caption', 'end');
      T(g, X(tau / 3600) + 6, Y(Pt.bdotRate(w0, tau, tau, true)) - 8, 'avec B-dot', 'dg-caption');
      D.h('line', { x1: X(tH), y1: PY, x2: X(tH), y2: PY + PH, class: 'dg-mine-line' }, g);
      D.h('circle', { cx: X(tH), cy: Y(s.omega), r: 6, class: 'dg-handle' }, g);
      for (let t = 0; t <= TMAXH; t += 3) T(g, X(t), PY + PH + 18, t + ' h', 'dg-label-mono', 'middle');
      T(g, PX, PY - 8, 'vitesse de rotation', 'dg-caption');
      ctx.readoutHtml(`<span>Rotation : ${D.val(s.omega, 2, '°/s', 'GLPointage.bdotRate', [w0, Math.round(tH * 3600), Math.round(tau), on])}</span>`
        + `<span>Constante de temps du B-dot : ${D.val(s.tauH, 1, 'h', 'GLPointage.bdotTauS', [h], { note: 'I / (k B²), hypothèses H' })}</span>`
        + `<span>Champ magnétique à cette altitude : ${D.val(Pt.fieldMicroT(h, Pt.H.latDeg), 0, 'µT', 'GLPointage.fieldMicroT', [h, Pt.H.latDeg])}</span>`);
      ctx.emit(s);
    }
    draw();
    return { state, set(v) { if (v.on != null) { on = !!v.on; ch.set(on); } if (v.t != null) { tH = v.t; sl.set(tH, true); } draw(); },
      reveal() { on = true; ch.set(true); return D.tween(0, TMAXH, 1800, v => { tH = v; sl.set(v, true); draw(); }, u => u); } };
  });

  /* ------------------------------------------------------------------ pointingGround (D11) */
  D.register('pointingGround', (ctx, p) => {
    const Pt = root.GLPointage, A = root.GLAdcs;
    if (!Pt || !A) return unavailable(ctx, 'le moteur d’attitude');
    const h = p.h || 500, pix = p.pixelUm || 5.5, foc = p.focalMm || 120, px = p.px || 1024;
    let err = p.err == null ? 1 : p.err;
    const W = 780, H = 390, CX = 390, GY = 250, RANGE = 50, SC = 340 / RANGE;   // ruler: ± 50 km over ± 340 px
    const svg = ctx.svgBox(W, H, 'Un satellite vise une cible au sol ; une erreur de pointage déplace le centre de l’image sur la règle des kilomètres.');
    const g = D.h('g', {}, svg);
    const sl = D.slider(ctx.controls, { label: 'Erreur de pointage', min: 0, max: 5, step: 0.05, value: err, digits: 2, unit: '°' });
    sl.on(v => { err = v; draw(); });
    function state() { const b = Pt.budget(h, err, pix, foc, px); return { err, geolocKm: b.dxKm, swathKm: b.swathKm, inside: b.inside, errMax: Pt.maxPointingErrDeg(h, pix, foc, px) }; }
    function draw() {
      const s = state(); clear(g);
      T(g, 20, 20, 'Hauteur pas à l’échelle ; règle au sol à l’échelle, en kilomètres');
      D.h('rect', { x: CX - 18, y: 40, width: 36, height: 24, class: 'dg-ink-box-fill' }, g);
      const ix = CX + Math.max(-RANGE, Math.min(RANGE, s.geolocKm)) * SC;
      D.h('line', { x1: CX, y1: 64, x2: CX, y2: GY, class: 'dg-dash' }, g);
      D.h('line', { x1: CX, y1: 64, x2: ix, y2: GY, class: s.inside ? 'dg-sight is-ok' : 'dg-sight' }, g);
      // swath on the ground, centred on the actual aim
      const half = s.swathKm / 2 * SC;
      D.h('rect', { x: ix - half, y: GY - 10, width: 2 * half, height: 20, style: `fill:${ACC};opacity:0.18;stroke:${ACC}` }, g);
      D.h('line', { x1: CX - RANGE * SC, y1: GY, x2: CX + RANGE * SC, y2: GY, class: 'dg-ground-line' }, g);
      for (let k = -RANGE; k <= RANGE; k += 10) { D.h('line', { x1: CX + k * SC, y1: GY + 12, x2: CX + k * SC, y2: GY + 20, class: 'dg-cote' }, g); T(g, CX + k * SC, GY + 36, (k < 0 ? '−' : '') + Math.abs(k), 'dg-label-mono', 'middle'); }
      T(g, CX + RANGE * SC, GY + 54, 'km', 'dg-label-mono', 'end');
      D.h('circle', { cx: CX, cy: GY, r: 6, style: `fill:${MINE};stroke:var(--surface);stroke-width:2` }, g);
      T(g, CX, GY - 18, 'cible', 'dg-label', 'middle');
      T(g, ix, GY + 58, 'image', 'dg-caption', 'middle');
      D.h('rect', { x: CX - 120, y: 340, width: 240, height: 30, rx: 4, class: 'dg-verdict', 'data-ok': String(s.inside) }, g);
      T(g, CX, 360, s.inside ? 'la cible est dans l’image' : 'la cible sort de l’image', 'dg-verdict-text', 'middle');
      ctx.readoutHtml(`<span>Écart au sol : ${D.val(s.geolocKm, 1, 'km', 'GLAdcs.geolocationErrorKm', [h, err])}</span>`
        + `<span>Fauchée : ${D.val(s.swathKm, 1, 'km', 'GLPointage.swathKm', [h, pix, foc, px])}</span>`
        + `<span>Erreur maximale : ${D.val(s.errMax, 2, '°', 'GLPointage.maxPointingErrDeg', [h, pix, foc, px])}</span>`);
      ctx.emit(s);
    }
    draw();
    return { state, set(v) { if (v.err != null) { err = v.err; sl.set(err, true); } draw(); },
      reveal() { const to = Math.min(5, state().errMax * 1.6); return D.tween(0, to, 1500, v => { err = v; sl.set(v, true); draw(); }, u => u); } };
  });

  /* ------------------------------------------------------------------ waterMask (D13) */
  const LEVELS = [['image', 'Image'], ['mask', 'Masque d’eau'], ['surface', 'Surface']];
  const CHAIN = [['Brut', 'comptes du capteur'], ['Étalonné', 'radiance'], ['Géoréférencé', 'réflectance au sommet de l’atmosphère'], ['Corrigé', 'réflectance de surface'], ['Dérivé', 'masque d’eau'], ['Mesure', 'surface en km²']];
  const DATES = { '2024-05-10': '10 mai 2024', '2024-10-21': '21 octobre 2024' };
  D.register('waterMask', (ctx, p) => {
    const I = root.GLImageChain, EO = root.GL_EO, PIX = root.GL_ENQ_PIX;
    if (!I || !EO || !PIX || !root.GLMesure) return unavailable(ctx, 'l’image du lac de Guiers');
    let date = p.date || '2024-10-21', level = p.level || 'image', f = p.f || 1;
    const box = I.GUIERS, base = I.waterStats(PIX.flood, date, EO, box, 1);
    const narrow = (root.innerWidth || 1024) < 600;            // on a phone the chain goes under the image
    const S = 3.8, IX = 30, IY = 30, IW = base.cols * S, IH = base.rows * S;
    const W = narrow ? IW + 60 : 780, H = IY + IH + 30;
    const svg = ctx.svgBox(W, H, 'L’image satellite du lac de Guiers, son masque d’eau et la surface mesurée.');
    const layer = EO.layers.find(l => l.id === 'eau-crues');
    const href = d => { const u = layer && layer.files[d]; return u ? (root.GLShell && root.GLShell.url ? root.GLShell.url(u) : u) : ''; };
    const clipId = 'dg-wm-' + Math.random().toString(36).slice(2, 8);
    const defs = D.h('defs', {}, svg); const cp = D.h('clipPath', { id: clipId }, defs); D.h('rect', { x: IX, y: IY, width: IW, height: IH }, cp);
    // D.h knows no <image>: made here in the SVG namespace
    const img = document.createElementNS('http://www.w3.org/2000/svg', 'image');
    D.attr(img, { x: IX - base.x0 * S, y: IY - base.y0 * S, width: EO.width * S, height: EO.height * S, preserveAspectRatio: 'none', 'clip-path': `url(#${clipId})` });
    svg.appendChild(img);
    const over = D.h('g', { 'clip-path': `url(#${clipId})` }, svg);
    D.h('rect', { x: IX, y: IY, width: IW, height: IH, class: 'dg-ink-box' }, svg);
    const side = D.h('g', {}, svg);
    D.choice(ctx.controls, 'Étape', LEVELS, level, v => { level = v; draw(); });
    if (p.dates) D.choice(ctx.controls, 'Date', p.dates.map(d => [d, DATES[d] || d]), date, v => { date = v; draw(); });
    let sl = null;
    if (p.agg) { sl = D.slider(ctx.controls, { label: 'Pixels regroupés', min: 1, max: 4, step: 1, value: f, digits: 0, format: v => v + ' × ' + v }); sl.on(v => { f = v; draw(); }); }
    function state() {
      const s = I.waterStats(PIX.flood, date, EO, box, f);
      return { date, level, f, n: s.n, edge: s.edge, km2: s.km2, errKm2: s.errKm2, pixelKm2: s.pixelKm2, pixelKm: s.pixelKm };
    }
    function draw() {
      const st = I.waterStats(PIX.flood, date, EO, box, f);
      D.attr(img, { href: href(date) });
      clear(over); clear(side);
      if (level !== 'image') {
        const bs = st.f * S;
        for (let r = 0; r < st.rows; r++) for (let q = 0; q < st.cols; q++) {
          const i = r * st.cols + q; if (!st.water[i]) continue;
          const edge = level === 'surface' && st.isEdge[i];
          D.h('rect', { x: IX + q * bs, y: IY + r * bs, width: bs, height: bs, style: `fill:${edge ? MINE : ACC};opacity:${edge ? 0.85 : 0.7}` }, over);
        }
      }
      // the processing chain, current step highlighted
      const cur = level === 'image' ? 3 : level === 'mask' ? 4 : 5, X = IX + IW + 50;
      if (!narrow) {
      T(side, X, 22, 'Chaîne de traitement', 'dg-label');
      CHAIN.forEach(([n, d], k) => {
        const y = 44 + k * 52, here = k === cur, before = k < 2;
        D.h('rect', { x: X, y, width: 330, height: 40, rx: 4, style: `fill:${here ? 'var(--tint-soft)' : 'var(--surface)'};stroke:${here ? 'var(--tint)' : LINE};stroke-width:${here ? 2 : 1}` }, side);
        T(side, X + 12, y + 17, n, 'dg-label');
        T(side, X + 12, y + 33, d + (before ? ' (pas publiés ici)' : k === 2 || k === 3 ? (k === 3 ? ' : produit NASA utilisé' : '') : ''), 'dg-caption');
        if (k < CHAIN.length - 1) D.h('line', { x1: X + 165, y1: y + 40, x2: X + 165, y2: y + 52, class: 'dg-thin' }, side);
      });
      T(side, X, 44 + CHAIN.length * 52 + 14, DATES[date] + ', VIIRS, fausses couleurs (NASA GIBS)', 'dg-caption');
      }
      let html = (narrow ? `<span>Étape ${cur + 1} sur ${CHAIN.length} de la chaîne : ${CHAIN[cur][0].toLowerCase()} (${CHAIN[cur][1]}), ${DATES[date]}</span>` : '') + `<span>Pixel de ${D.val(st.pixelKm, 2, 'km', 'GLImageChain.waterStats', ['GL_ENQ_PIX.flood', date, 'GL_EO', 'GUIERS', st.f], { note: 'côté moyen d’un pixel' })} de côté</span>`;
      if (level !== 'image') html += `<span>Pixels d’eau : ${D.val(st.n, 0, '', 'GLImageChain.waterStats', ['GL_ENQ_PIX.flood', date, 'GL_EO', 'GUIERS', st.f], { note: 'champ n' })}</span>`;
      if (level === 'surface') html += `<span>Surface : ${D.val(st.km2, 0, 'km²', 'GLImageChain.waterStats', ['GL_ENQ_PIX.flood', date, 'GL_EO', 'GUIERS', st.f], { note: 'champ km2' })} ± ${D.val(st.errKm2, 0, 'km²', 'GLImageChain.waterStats', ['GL_ENQ_PIX.flood', date, 'GL_EO', 'GUIERS', st.f], { note: 'moitié des pixels de bord' })}</span>`;
      ctx.readoutHtml(html);
      ctx.emit(state());
    }
    draw();
    return { state, set(v) { if (v.level) level = v.level; if (v.date) date = v.date; if (v.f) { f = v.f; if (sl) sl.set(f, true); } draw(); },
      reveal() {
        const want = p.revealTo || 'mask';
        return new Promise(res => setTimeout(() => { level = want; ctx.controls.querySelectorAll('.dg-seg')[0].querySelectorAll('button').forEach((b, k) => b.setAttribute('aria-pressed', String(LEVELS[k][0] === want))); draw(); res(); }, D.reduced() ? 0 : 700));
      } };
  });
})(window);
