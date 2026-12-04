/* trilateration — three distances, three circles, one point: where is the phone? Then shift its clock.
 * Teaching model of gnss.js (flat 2-D, anchors placed around the country, distances in km). Towns placed from their
 * latitude and longitude (GLMission.PLACES), equirectangular projection. The phone only RECEIVES.
 * Engines: GLGnss.measure (distances + clock bias), GLGnss.fix (least squares), GLPhysics.clockErrorToDistanceKm.
 * params: { horloge: 0, vrai: 'kaolack' }
 * state:  { clockUs, biasKm, guess: { x, y }, errGuessKm, fixErrKm }
 */
(function (D) {
  'use strict';
  D.register('trilateration', (ctx, p) => {
    const G = window.GLGnss, P = window.GLPhysics, PL = window.GLMission.PLACES;
    const lat0 = 14.4, lon0 = -14.8, KX = 111.32 * Math.cos(lat0 * Math.PI / 180), KY = 110.57;   // km per degree
    const toKm = pl => ({ x: (pl.lon - lon0) * KX, y: (pl.lat - lat0) * KY });
    const W = 720, H = 460, S = 0.62, CX = 360, CY = 230;                // px per km
    const sx = x => CX + x * S, sy = y => CY - y * S;
    const svg = ctx.svgBox(W, H, 'Des villes du Sénégal, trois émetteurs et les cercles de distance qui se croisent.');
    const towns = ['dakar', 'thies', 'saintlouis', 'kaolack', 'tambacounda', 'ziguinchor', 'matam', 'kolda'].filter(k => PL[k]);
    towns.forEach(k => { const q = toKm(PL[k]); D.h('circle', { cx: sx(q.x), cy: sy(q.y), r: 3, class: 'dg-ink-fill' }, svg); D.h('text', { x: sx(q.x) + 6, y: sy(q.y) - 6, class: 'dg-caption' }, svg, PL[k].name); });
    D.h('text', { x: 16, y: H - 14, class: 'dg-caption' }, svg, 'Modèle à plat : les satellites sont posés sur la carte pour montrer le principe.');
    const anchors = [{ x: -330, y: 250 }, { x: 420, y: 230 }, { x: 60, y: -300 }];
    const truth = toKm(PL[p.vrai || 'kaolack'] || PL.kaolack);
    const circles = anchors.map((a, i) => {
      D.h('rect', { x: sx(a.x) - 7, y: sy(a.y) - 7, width: 14, height: 14, class: 'dg-ink-box-fill' }, svg);
      D.h('text', { x: sx(a.x) + 12, y: sy(a.y) + 4, class: 'dg-label' }, svg, 'Satellite ' + (i + 1));
      return D.h('circle', { cx: sx(a.x), cy: sy(a.y), class: 'dg-range' }, svg);
    });
    const pin = D.h('g', { class: 'dg-obj is-current' }, svg);
    D.h('circle', { cx: 0, cy: 0, r: 9, class: 'dg-handle' }, pin);
    D.h('text', { x: 12, y: -10, class: 'dg-label' }, pin, 'ton pari');
    const fixM = D.h('g', { hidden: true }, svg);
    D.h('path', { d: 'M-8,-8 L8,8 M-8,8 L8,-8', class: 'dg-ink-strong' }, fixM);
    let clockUs = p.horloge || 0, guess = { x: 0, y: 0 }, revealed = false;
    const sl = D.slider(ctx.controls, { label: 'Erreur de l’horloge du téléphone', min: 0, max: 1000, step: 10, value: clockUs * 1000, format: v => D.fmt(v / 1000, 2) + ' µs' });
    sl.on(v => { clockUs = v / 1000; draw(); });
    D.drag(svg, pin, q => { guess = { x: (q.x - CX) / S, y: (CY - q.y) / S }; draw(); });
    function state() {
      const m = G.measure(anchors, truth, clockUs * 1e-6), f = G.fix(m);
      return { clockUs, biasKm: P.clockErrorToDistanceKm(clockUs * 1e-6), guess, errGuessKm: G.dist(guess, truth), fixErrKm: G.dist(f, truth), fix: f, m, revealed };
    }
    function draw() {
      const s = state();
      s.m.forEach((c, i) => D.attr(circles[i], { r: (c.d * S).toFixed(1) }));
      D.attr(pin, { transform: `translate(${sx(guess.x).toFixed(1)},${sy(guess.y).toFixed(1)})` });
      fixM.hidden = !revealed; D.attr(fixM, { transform: `translate(${sx(s.fix.x).toFixed(1)},${sy(s.fix.y).toFixed(1)})` });
      let html = `<span>Ton pari est à ${D.val(s.errGuessKm, 0, 'km', 'GLGnss.dist', ['pari', 'position vraie'])} du téléphone.</span>`;
      if (clockUs > 0) html += `<span>Une horloge en avance de ${D.fmt(clockUs, 2)} µs allonge chaque distance de ${D.val(s.biasKm, 1, 'km', 'GLPhysics.clockErrorToDistanceKm', [clockUs * 1e-6])} : les trois cercles ne se croisent plus en un point.</span>`;
      if (revealed) html += `<span>Position calculée à ${D.val(s.fixErrKm, 1, 'km', 'GLGnss.fix', ['distances mesurées'])} de la vraie.</span>`;
      ctx.readoutHtml(html);
      ctx.emit(s);
    }
    draw();
    return { state, set(q) { if (q.horloge != null) { clockUs = q.horloge; sl.set(clockUs * 1000, true); draw(); } }, reveal() { revealed = true; const g0 = Object.assign({}, guess); return D.tween(0, 1, 900, u => { guess = { x: g0.x + (truth.x - g0.x) * u, y: g0.y + (truth.y - g0.y) * u }; draw(); }); } };
  });
})(window.GLDiagram);
