/* cannon — Newton's cannon on a mountain above Dakar (Senegal at the top of the disc), and the « poids » mode:
 * an astronaut you pull up, whose weight arrow follows the local gravity.
 * Engines: GLPhysics.newtonCannon (trajectory, outcome, range), circularSpeed, gravityAt. True scale.
 * params: { v: 5, h: 100, mode: 'canon' | 'poids', hPoids: 400 }
 * state:  canon -> { v, h, outcome, rangeKm, vOrbit } ; poids -> { h, g, gRatio }
 */
(function (D) {
  'use strict';
  const OUT = { crash: 'retombe', orbit: 'fait le tour de la Terre', escape: 's’échappe' };
  D.register('cannon', (ctx, p) => {
    const P = window.GLPhysics, R = P.C.R_EARTH;
    return p.mode === 'poids' ? weight(ctx, p, P, R) : cannon(ctx, p, P, R);
  });

  function cannon(ctx, p, P, R) {
    const W = 600, H = 600, CX = 300, CY = 330, S = 150 / R;   // 150 px = Earth radius
    const h0 = p.h || 100;
    const svg = ctx.svgBox(W, H, 'Le canon de Newton au sommet d’une montagne au-dessus de Dakar, et la trajectoire du boulet.');
    D.h('circle', { cx: CX, cy: CY, r: R * S, class: 'dg-earth' }, svg);
    // Senegal at the top: a short coast mark and the town
    D.h('path', { d: D.arcPath(CX, CY, R * S, -4, 4), class: 'dg-ink-strong' }, svg);
    D.h('text', { x: CX + 14, y: CY - R * S + 20, class: 'dg-label' }, svg, 'Dakar');
    const mtTop = CY - (R + h0) * S;
    D.h('path', { d: `M${CX - 10},${CY - R * S + 1} L${CX},${mtTop} L${CX + 10},${CY - R * S + 1}`, class: 'dg-ink' }, svg);
    D.h('text', { x: CX - 16, y: mtTop - 8, class: 'dg-label-mono', 'text-anchor': 'end' }, svg, D.fmt(h0, 0) + ' km');
    const path = D.h('path', { class: 'dg-traj' }, svg);
    const ball = D.h('circle', { r: 6, class: 'dg-handle' }, svg);
    D.h('rect', { x: CX - 6, y: mtTop - 6, width: 18, height: 8, class: 'dg-ink-fill' }, svg);
    let v = p.v || 5, res = null, anim = 0;
    const sl = D.slider(ctx.controls, { label: 'Vitesse horizontale du boulet', min: 1, max: 12, step: 0.1, value: v, digits: 1, unit: 'km/s' });
    const fire = D.h('button', { type: 'button', class: 'btn btn-line btn-sm dg-fire' }, ctx.controls, 'Tirer');
    sl.on(x => { v = x; compute(); });
    fire.addEventListener('click', () => shoot());
    // pulling the ball sideways sets the speed (the further you pull, the faster)
    D.drag(svg, ball, q => { const x = Math.max(1, Math.min(12, 1 + (q.x - CX) / 22)); v = Math.round(x * 10) / 10; sl.set(v, true); compute(); });
    function compute() {
      cancelAnimationFrame(anim);
      res = P.newtonCannon(v, h0);
      const pts = res.points.map(([x, y]) => [CX + x * S, CY - y * S]).filter(([x, y]) => x > -50 && x < W + 50 && y > -50 && y < H + 50);
      D.attr(path, { d: 'M' + pts.map(([x, y]) => D.pt(x, y)).join('L') });
      path.classList.toggle('is-orbit', res.outcome === 'orbit');
      D.attr(ball, { cx: CX, cy: mtTop - 2 });
      read();
    }
    function read() {
      const vo = P.circularSpeed(h0);
      let html = `<span>Le boulet ${OUT[res.outcome]}${res.outcome === 'crash' ? ' à ' + D.val(res.rangeKm, 0, 'km', 'GLPhysics.newtonCannon', [v, h0], { note: 'distance au sol depuis le pied de la montagne' }) + ' de Dakar' : ''}.</span>`;
      html += `<span>Vitesse d’orbite à cette altitude : ${D.val(vo, 2, 'km/s', 'GLPhysics.circularSpeed', [h0], { domain: 'orbite circulaire, Terre sphérique sans air' })}</span>`;
      ctx.readoutHtml(html);
      ctx.emit(state());
    }
    function state() { return { v, h: h0, outcome: res.outcome, rangeKm: res.rangeKm, vOrbit: P.circularSpeed(h0) }; }
    function shoot() {
      const pts = res.points; const n = pts.length; const t0 = performance.now();
      const dur = D.reduced() ? 0 : Math.min(4000, 900 + n * 2);
      cancelAnimationFrame(anim);
      const step = now => {
        const u = dur ? Math.min(1, Math.max(0, (now - t0) / dur)) : 1;     // physical time: linear (the frame time can precede t0)
        const [x, y] = pts[Math.min(n - 1, Math.floor(u * (n - 1)))];
        D.attr(ball, { cx: CX + x * S, cy: CY - y * S });
        if (u < 1) anim = requestAnimationFrame(step);
      };
      anim = requestAnimationFrame(step);
    }
    compute();
    return {
      state,
      set(q) { if (q.v) { v = q.v; sl.set(v, true); compute(); } },
      reveal() { return D.tween(v, Math.round(P.circularSpeed(h0) * 100) / 100, 700, x => { v = x; sl.set(x, true); compute(); }).then(() => { compute(); shoot(); }); },
      dispose() { cancelAnimationFrame(anim); },
    };
  }

  function weight(ctx, p, P, R) {
    const W = 600, H = 420, X = 300, Y0 = 380;
    const LMIN = 0, LMAX = Math.log10(40000);
    const yOf = hKm => Y0 - 20 - (Math.log10(1 + hKm) - LMIN) / (LMAX - LMIN) * 300;
    const hOf = y => Math.pow(10, (Y0 - 20 - y) / 300 * (LMAX - LMIN)) - 1;
    const svg = ctx.svgBox(W, H, 'Un astronaute qu’on monte en altitude : la flèche de son poids suit la pesanteur locale.');
    D.h('path', { d: `M0,${Y0} Q${X},${Y0 - 30} ${W},${Y0}`, class: 'dg-ink' }, svg);
    D.h('text', { x: 20, y: Y0 + 26, class: 'dg-label' }, svg, 'Sol, à Dakar');
    D.h('line', { x1: X - 120, y1: Y0 - 20, x2: X - 120, y2: yOf(40000), class: 'dg-thin' }, svg);
    [[0, '0'], [100, '100 km'], [400, '400 km'], [2000, '2 000 km'], [36000, '36 000 km']].forEach(([hk, t]) => {
      const y = yOf(hk);
      D.h('line', { x1: X - 126, y1: y, x2: X - 114, y2: y, class: 'dg-ink' }, svg);
      D.h('text', { x: X - 132, y: y + 4, class: 'dg-label-mono', 'text-anchor': 'end' }, svg, t);
    });
    D.h('text', { x: X - 120, y: yOf(40000) - 10, class: 'dg-caption', 'text-anchor': 'middle' }, svg, 'altitude, échelle logarithmique');
    const astro = D.h('g', { class: 'dg-obj is-current' }, svg);
    D.h('circle', { cx: 0, cy: -16, r: 7, class: 'dg-handle' }, astro);
    D.h('path', { d: 'M0,-9 L0,8 M-8,-2 L8,-2 M0,8 L-6,20 M0,8 L6,20', class: 'dg-mine-line' }, astro);
    const arrow = D.h('line', { x1: 40, y1: 0, x2: 40, y2: 60, class: 'dg-arrow', 'marker-end': '' }, astro);
    const ref = D.h('line', { x1: 60, y1: 0, x2: 60, y2: 80, class: 'dg-dash' }, astro);
    D.h('text', { x: 68, y: 84, class: 'dg-caption' }, astro, 'poids au sol');
    const lab = D.h('text', { x: 48, y: 30, class: 'dg-label-mono' }, astro);
    let h = p.hPoids || 400;
    const sl = D.slider(ctx.controls, { label: 'Altitude de l’astronaute', min: 0, max: 36000, step: 10, value: h, digits: 0, unit: 'km', log: false });
    sl.on(x => { h = x; draw(); });
    D.drag(svg, astro, q => { h = Math.max(0, Math.min(36000, Math.round(hOf(q.y) / 10) * 10)); sl.set(h, true); draw(); });
    function state() { const g = P.gravityAt(h); return { h, g, gRatio: g / P.gravityAt(0) }; }
    function draw() {
      const s = state();
      D.attr(astro, { transform: `translate(${X},${yOf(h).toFixed(1)})` });
      D.attr(arrow, { y2: (8 + 80 * s.gRatio).toFixed(1) });
      lab.textContent = D.fmt(100 * s.gRatio, 0) + ' %';
      ctx.readoutHtml(`<span>Pesanteur à ${D.fmt(h, 0)} km : ${D.val(s.g, 2, 'm/s²', 'GLPhysics.gravityAt', [h])}</span><span>soit ${D.val(100 * s.gRatio, 0, '% du sol', 'GLPhysics.gravityAt', [h, 0], { note: 'gravityAt(h) / gravityAt(0)' })}</span>`);
      ctx.emit(s);
    }
    draw();
    return { state, set(q) { if (q.hPoids != null) { h = q.hPoids; sl.set(h, true); draw(); } }, reveal() { return D.tween(h, 400, 700, x => { h = x; sl.set(x, true); draw(); }); } };
  }
})(window.GLDiagram);
