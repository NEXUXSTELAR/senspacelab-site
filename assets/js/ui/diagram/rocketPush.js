/* rocketPush — a rocket that pushes on its own gases: add propellant, add a stage, switch the air on or off.
 * Engine: GLFusee.launch(totalProp, stages, ve) (optimal split, 1 t payload, 10 % structure) and GLFusee.need(h)
 * (orbital speed + losses, GLPhysics.deltaVToLEO). The air switch changes nothing in the engine: in the vacuum the
 * gases still push (that is the point of lesson A6), so the speed gained is the same, and the drawing says why.
 * params: { ve: 3, etages: 1, prop: 50000, air: true }
 * state:  { prop, etages, ve, dv, need, ok, air }
 */
(function (D) {
  'use strict';
  D.register('rocketPush', (ctx, p) => {
    const F = window.GLFusee;
    const W = 700, H = 420;
    const svg = ctx.svgBox(W, H, 'Une fusée, ses réservoirs, ses gaz éjectés et la vitesse qu’elle gagne.');
    const air = D.h('rect', { x: 0, y: 0, width: 330, height: H, class: 'dg-air' }, svg);
    const airT = D.h('text', { x: 16, y: 26, class: 'dg-caption' }, svg);
    const body = D.h('g', {}, svg);
    const gauge = D.h('g', { transform: 'translate(400,40)' }, svg);
    let prop = p.prop || 50000, n = p.etages || 1, ve = p.ve || 3, withAir = p.air !== false;
    const sl = D.slider(ctx.controls, { label: 'Carburant au décollage', min: F.PROP_MIN, max: F.PROP_MAX, step: 1000, log: true, value: prop, digits: 0, unit: 'kg' });
    sl.on(v => { prop = v; draw(); });
    const stg = D.choice(ctx.controls, 'Étages', [[1, 'Un'], [2, 'Deux'], [3, 'Trois']], n, v => { n = v; draw(); });
    const airC = D.choice(ctx.controls, 'Autour de la fusée', [[true, 'Air'], [false, 'Vide']], withAir, v => { withAir = v; draw(); });
    void stg; void airC;
    function state() { const r = F.launch(prop, n, ve); return { prop, etages: n, ve, dv: r.dv, need: r.need, ok: r.ok, air: withAir, stages: r.stages, payload: r.payload }; }
    function draw() {
      const s = state();
      air.classList.toggle('is-off', !withAir);
      airT.textContent = withAir ? 'Dans l’air' : 'Dans le vide : rien sur quoi « s’appuyer », et pourtant…';
      while (body.firstChild) body.firstChild.remove();
      // stack: stage heights proportional to the cube root of their mass (readable), payload on top
      const cx = 165; let y = 360;
      D.h('path', { d: `M${cx - 22},${y} l-14,40 M${cx + 22},${y} l14,40 M${cx},${y} l0,44`, class: 'dg-gas' }, body);
      s.stages.forEach((st, i) => {
        const hgt = 30 + 18 * Math.cbrt((st.prop + st.dry) / 1000);
        y -= hgt;
        D.h('rect', { x: cx - 26 + i * 3, y, width: 52 - i * 6, height: hgt - 2, class: 'dg-stage' }, body);
        D.h('rect', { x: cx - 22 + i * 3, y: y + 4, width: 44 - i * 6, height: (hgt - 10) * 0.9, class: 'dg-fuel' }, body);
        D.h('text', { x: cx + 40, y: y + hgt / 2 + 4, class: 'dg-caption' }, body, 'étage ' + (i + 1));
      });
      D.h('path', { d: `M${cx - 16},${y} L${cx},${y - 34} L${cx + 16},${y} Z`, class: 'dg-handle' }, body);
      D.h('text', { x: cx + 40, y: y - 12, class: 'dg-caption' }, body, 'satellite et coiffe');
      // gauge: speed gained vs speed needed for a 500 km orbit
      while (gauge.firstChild) gauge.firstChild.remove();
      const GH = 300, top = 12, Y = v => GH - v / top * GH;
      D.h('rect', { x: 0, y: 0, width: 40, height: GH, class: 'dg-ink-box' }, gauge);
      D.h('rect', { x: 0, y: Y(Math.min(top, s.dv)), width: 40, height: GH - Y(Math.min(top, s.dv)), class: s.ok ? 'dg-bar-ok' : 'dg-bar-up' }, gauge);
      D.h('line', { x1: -8, y1: Y(s.need), x2: 120, y2: Y(s.need), class: 'dg-dash' }, gauge);
      D.h('text', { x: 50, y: Y(s.need) - 6, class: 'dg-label' }, gauge, 'nécessaire pour l’orbite');
      D.h('text', { x: 50, y: Y(Math.min(top, s.dv)) + 16, class: 'dg-label-mono' }, gauge, D.fmt(s.dv, 1) + ' km/s gagnés');
      ctx.readoutHtml(`<span>Vitesse gagnée : ${D.val(s.dv, 2, 'km/s', 'GLFusee.launch', [Math.round(prop), n, ve], { note: 'Tsiolkovski par étage, charge utile 1 t, structure 10 %' })}</span><span>Nécessaire pour une orbite à 500 km : ${D.val(s.need, 2, 'km/s', 'GLFusee.need', [500], { note: 'vitesse orbitale + pertes forfaitaires' })}</span><span>${s.ok ? 'Le satellite atteint l’orbite.' : 'Le satellite retombe : il manque de la vitesse.'}</span>`);
      ctx.emit(s);
    }
    draw();
    return { state, set(q) { if (q.etages) { n = q.etages; stg.set(n); } draw(); }, reveal() { n = 2; stg.set(2); return D.tween(prop, Math.max(prop, 150000), 900, v => { prop = v; sl.set(v, true); draw(); }); } };
  });
})(window.GLDiagram);
