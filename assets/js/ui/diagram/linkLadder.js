/* linkLadder — the link budget as a ladder of decibels: every term is a step up or down, the last step is the
 * margin. Pull the emitted power (PIRE) step or the elevation, and watch the margin cross zero.
 * Engine: GLPhysics.linkBudget(el, h, ant, env, over) with GaindéSat-1A hypotheses (physics.LINK).
 * params: { h: 500, el: 30, ant: 'fixed', env: 'city', rb: 2400 }
 * state:  { el, eirp, terms: [{ id, label, db }], ebn0, need, margin }
 */
(function (D) {
  'use strict';
  D.register('linkLadder', (ctx, p) => {
    const P = window.GLPhysics;
    const h = p.h || 500, env = p.env || 'city';
    let el = p.el == null ? 30 : p.el, ant = p.ant || 'fixed', eirp = -1;
    const W = 760, H = 420, X0 = 70, Y0 = 30, HH = 340;
    const svg = ctx.svgBox(W, H, 'Le bilan de liaison en échelle de décibels, du signal émis à la marge.');
    const g = D.h('g', {}, svg);
    const sl = D.slider(ctx.controls, { label: 'Élévation du satellite', min: 0, max: 90, step: 1, value: el, digits: 0, unit: '°' });
    sl.on(x => { el = x; draw(); });
    const sp = D.slider(ctx.controls, { label: 'Puissance émise (PIRE)', min: -10, max: 10, step: 0.5, value: eirp, digits: 1, unit: 'dBW' });
    sp.on(x => { eirp = x; draw(); });
    D.choice(ctx.controls, 'Antenne au sol', [['fixed', 'Fixe'], ['yagi', 'Yagi']], ant, v => { ant = v; draw(); });
    function budget() { return P.linkBudget(el, h, ant, env, { eirp, rb: p.rb || 2400 }); }
    function state() {
      const b = budget();
      const terms = [
        { id: 'eirp', label: 'PIRE émise', db: eirp },
        { id: 'fspl', label: 'Perte en espace libre', db: -b.fspl },
        { id: 'pertes', label: 'Polarisation et atmosphère', db: b.c - eirp + b.fspl - b.gr },
        { id: 'gr', label: 'Gain de l’antenne au sol', db: b.gr },
        { id: 'n0', label: 'Bruit (N0)', db: -b.n0 },
        { id: 'rb', label: 'Débit (bit/s)', db: b.ebn0 - b.cn0 },
        { id: 'need', label: 'Seuil et marge exigée', db: -b.need },
      ];
      return { el, eirp, ant, terms, ebn0: b.ebn0, need: b.need, margin: b.margin, d: b.d };
    }
    function draw() {
      const s = state();
      while (g.firstChild) g.firstChild.remove();
      // running sum, drawn as steps; vertical scale fits 0..max(|cum|)
      let cum = 0; const pts = [];
      s.terms.forEach(t => { const a = cum; cum += t.db; pts.push([a, cum, t]); });
      const lo = Math.min(0, ...pts.map(q => Math.min(q[0], q[1]))), hi = Math.max(0, ...pts.map(q => Math.max(q[0], q[1])));
      const Y = v => Y0 + (hi - v) / (hi - lo) * HH;
      const step = (W - X0 - 150) / pts.length;
      D.h('line', { x1: X0 - 10, y1: Y(0), x2: W - 20, y2: Y(0), class: 'dg-dash' }, g);
      D.h('text', { x: X0 - 14, y: Y(0) + 4, class: 'dg-label-mono', 'text-anchor': 'end' }, g, '0 dB');
      pts.forEach(([a, b, t], i) => {
        const x = X0 + i * step;
        D.h('rect', { x: x + 4, y: Math.min(Y(a), Y(b)), width: step - 8, height: Math.max(1, Math.abs(Y(a) - Y(b))), class: t.db >= 0 ? 'dg-bar-up' : 'dg-bar-down' }, g);
        if (i < pts.length - 1) D.h('line', { x1: x + step - 4, y1: Y(b), x2: x + step + 4, y2: Y(b), class: 'dg-thin' }, g);
        D.h('text', { x: x + step / 2, y: Math.min(Y(a), Y(b)) - 6, class: 'dg-label-mono', 'text-anchor': 'middle' }, g, (t.db >= 0 ? '+' : '−') + D.fmt(Math.abs(t.db), 1));
        D.h('text', { x: x + step / 2, y: H - 6, class: 'dg-caption', 'text-anchor': 'middle' }, g, t.label.length > 16 ? t.label.split(' ')[0] : t.label);
      });
      const xm = X0 + pts.length * step + 10;
      D.h('line', { x1: xm, y1: Y(0), x2: xm, y2: Y(s.margin), class: s.margin >= 0 ? 'dg-margin-ok' : 'dg-margin-ko' }, g);
      D.h('text', { x: xm + 8, y: Y(s.margin) + 4, class: 'dg-label' }, g, 'marge ' + (s.margin >= 0 ? '+' : '−') + D.fmt(Math.abs(s.margin), 1) + ' dB');
      ctx.readoutHtml(`<span>Distance : ${D.val(s.d, 0, 'km', 'GLPhysics.slantRange', [el, h])}</span><span>Eb/N0 : ${D.val(s.ebn0, 1, 'dB', 'GLPhysics.linkBudget', [el, h, ant, env, { eirp }])}</span><span>Marge : ${D.val(s.margin, 1, 'dB', 'GLPhysics.linkBudget', [el, h, ant, env, { eirp }], { note: 'Eb/N0 − (seuil + marge exigée), hypothèses de GaindéSat-1A' })} : ${s.margin >= 0 ? 'le message passe' : 'le message ne passe pas'}</span>`);
      ctx.emit(s);
    }
    draw();
    return { state, set(q) { if (q.el != null) { el = q.el; sl.set(el, true); } draw(); }, reveal() { return D.tween(el, 90, 1200, x => { el = Math.round(x); sl.set(el, true); draw(); }, u => u); } };
  });
})(window.GLDiagram);
