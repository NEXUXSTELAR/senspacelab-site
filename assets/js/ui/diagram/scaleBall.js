/* scaleBall — the Earth as a 22 cm football; place the ISS, the geostationary satellites and the Moon on a string.
 * Engine: GLEchelles (scaled distances, check of a guess). Logarithmic string: one graduation = ×10, written on the drawing.
 * params: { objets: ['iss', 'geo', 'lune'], mode: 'pari' | 'vrai' }
 * state:  { obj, guessM, truthM, ratio, ok, revealed }
 */
(function (D) {
  'use strict';
  const NAMES = { iss: 'Station spatiale', geo: 'Satellite géostationnaire', lune: 'Lune' };
  const SHORT = { iss: 'ISS', geo: 'Géostationnaire', lune: 'Lune' };
  D.register('scaleBall', (ctx, p) => {
    const E = window.GLEchelles;
    const objs = (p.objets || ['iss', 'geo', 'lune']).filter(id => E.OBJECTS[id]);
    const W = 760, H = 250, X0 = 150, X1 = 730, Y = 150;
    const LMIN = -3, LMAX = 1.3;               // 1 mm .. 20 m from the ball surface (log10 of metres)
    const xOf = m => X0 + (Math.log10(Math.max(m, 1e-3)) - LMIN) / (LMAX - LMIN) * (X1 - X0);
    const mOf = x => Math.pow(10, LMIN + (Math.min(X1, Math.max(X0, x)) - X0) / (X1 - X0) * (LMAX - LMIN));
    const svg = ctx.svgBox(W, H, 'La Terre réduite à un ballon de 22 cm et une ficelle graduée pour placer les objets.');
    const g = D.h('g', {}, svg);
    // ball (not on the log axis: drawn as an object at the start of the string)
    D.h('circle', { cx: 80, cy: Y, r: 62, class: 'dg-earth' }, g);
    D.h('path', { d: 'M28,' + (Y - 20) + ' Q80,' + (Y - 4) + ' 132,' + (Y - 20) + ' M24,' + (Y + 18) + ' Q80,' + (Y + 36) + ' 136,' + (Y + 18), class: 'dg-thin' }, g);
    D.h('text', { x: 80, y: Y + 92, class: 'dg-label', 'text-anchor': 'middle' }, g, 'Ballon de 22 cm');
    // string + decades
    D.h('line', { x1: 142, y1: Y, x2: X1 + 10, y2: Y, class: 'dg-string' }, g);
    const marks = [[1e-3, '1 mm'], [1e-2, '1 cm'], [0.1, '10 cm'], [1, '1 m'], [10, '10 m']];
    marks.forEach(([m, t]) => {
      const x = xOf(m);
      D.h('line', { x1: x, y1: Y - 6, x2: x, y2: Y + 6, class: 'dg-ink' }, g);
      D.h('text', { x, y: Y + 26, class: 'dg-label-mono', 'text-anchor': 'middle' }, g, t);
      for (let k = 2; k < 10; k++) { const xx = xOf(m * k); if (xx < X1 + 2) D.h('line', { x1: xx, y1: Y - 3, x2: xx, y2: Y + 3, class: 'dg-thin' }, g); }
    });
    D.h('text', { x: X1 + 10, y: Y + 48, class: 'dg-caption', 'text-anchor': 'end' }, g, 'Ficelle graduée en échelle logarithmique : chaque grand trait vaut dix fois le précédent.');
    // object markers
    const guess = {}, truth = {}, nodes = {};
    objs.forEach((id, i) => {
      truth[id] = E.scaled(id);                                  // metres, from the reference (surface or centre)
      guess[id] = [0.03, 0.3, 3][i % 3];
      const n = D.h('g', { class: 'dg-obj', 'data-obj': id }, g);
      D.h('line', { x1: 0, y1: Y, x2: 0, y2: Y - 56 - i * 22, class: 'dg-thin' }, n);
      D.h('circle', { cx: 0, cy: Y, r: 7, class: 'dg-handle' }, n);
      D.h('text', { x: 0, y: Y - 62 - i * 22, class: 'dg-label', 'text-anchor': 'middle' }, n, SHORT[id]);
      const tr = D.h('g', { class: 'dg-truth', hidden: true }, g);
      D.h('line', { x1: 0, y1: Y - 14, x2: 0, y2: Y + 14, class: 'dg-ink-strong' }, tr);
      nodes[id] = { n, tr };
    });
    let cur = objs[0], revealed = p.mode === 'vrai';
    const pick = D.choice(ctx.controls, 'Objet à placer', objs.map(id => [id, SHORT[id]]), cur, v => { cur = v; sl.set(guess[cur], true); draw(); });
    const sl = D.slider(ctx.controls, { label: 'Distance sur la ficelle', min: 0.001, max: 20, step: 0.0001, log: true, value: guess[cur], format: v => { const u = E.unitFor(v); return D.fmt(u.value, u.decimals) + ' ' + u.unit; } });
    sl.on(v => { guess[cur] = v; draw(); });
    // the hand drags the marker itself
    objs.forEach(id => D.drag(svg, nodes[id].n, q => { if (cur !== id) { cur = id; pick.set(id); } guess[id] = mOf(q.x); sl.set(guess[id], true); draw(); }));
    const toSurface = id => E.OBJECTS[id].ref === 'centre' ? Math.max(1e-3, truth[id] - E.BALL_R) : truth[id];
    function state() {
      const c = E.check(cur, E.OBJECTS[cur].ref === 'centre' ? guess[cur] + E.BALL_R : guess[cur]);
      return { obj: cur, guessM: guess[cur], truthM: truth[cur], ratio: c.ratio, ok: c.ok, revealed };
    }
    function draw() {
      objs.forEach(id => {
        D.attr(nodes[id].n, { transform: `translate(${xOf(guess[id]).toFixed(1)},0)`, 'aria-current': id === cur ? 'true' : null });
        nodes[id].n.classList.toggle('is-current', id === cur);
        nodes[id].tr.hidden = !revealed; if (revealed) D.attr(nodes[id].tr, { transform: `translate(${xOf(toSurface(id)).toFixed(1)},0)` });
      });
      const s = state();
      const u = E.unitFor(s.guessM);
      let html = `<span>${NAMES[cur]} : ton pari, ${D.fmt(u.value, u.decimals)} ${u.unit} du ballon</span>`;
      if (revealed) {
        const t = E.unitFor(toSurface(cur));
        html += `<span>À l’échelle : ${D.val(t.value, t.decimals, t.unit, 'GLEchelles.scaled', [cur])}</span><span>${s.ok ? 'Bien placé (à 30 % près).' : s.ratio > 1 ? 'Trop loin : l’objet est plus près du ballon.' : 'Trop près : l’objet est plus loin.'}</span>`;
      }
      ctx.readoutHtml(html);
      ctx.emit(s);
    }
    draw();
    return {
      state,
      set(q) { if (q.mode) { revealed = q.mode === 'vrai'; draw(); } },
      reveal() {
        revealed = true;
        return Promise.all(objs.map(id => D.tween(guess[id], toSurface(id), 900, v => { guess[id] = v; if (id === cur) sl.set(v, true); draw(); }))).then(draw);
      },
    };
  });
})(window.GLDiagram);
