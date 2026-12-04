/* decayCurve — the real altitude of GaindéSat-1A from its published orbital elements (CelesTrak, GL_TLES).
 * Pari: only the first months are drawn; drag the marker to the day you think it re-entered, then reveal.
 * Engine: GLDecay.series (mean altitude from the mean motion of each TLE), altitudeAt, descentRate.
 * The last TLE epoch is not an hour of re-entry (correction C3 of R4a): the drawing says « dernier TLE ».
 * params: { pari: true, visibleJours: 180 }
 * state:  { guess (ms), real (ms, last TLE), errDays, revealed, t, h }
 */
(function (D) {
  'use strict';
  const DAY = 86400000;
  const dfmt = t => new Date(t).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  D.register('decayCurve', (ctx, p) => {
    const G = window.GLDecay, s = G.series(window.GL_TLES);
    const t0 = s[0].t, tEnd = s[s.length - 1].t;
    const tMax = Date.UTC(2027, 0, 1), hMax = 520, hMin = 150;
    const W = 760, H = 380, X0 = 60, X1 = 730, Y0 = 20, Y1 = 330;
    const X = t => X0 + (t - t0) / (tMax - t0) * (X1 - X0), Y = h => Y0 + (hMax - h) / (hMax - hMin) * (Y1 - Y0);
    const T = x => t0 + (Math.min(X1, Math.max(X0, x)) - X0) / (X1 - X0) * (tMax - t0);
    const svg = ctx.svgBox(W, H, 'Altitude de GaindéSat-1A au fil des jours, d’après ses éléments orbitaux publiés.');
    D.h('line', { x1: X0, y1: Y1, x2: X1, y2: Y1, class: 'dg-ink' }, svg);
    D.h('line', { x1: X0, y1: Y0, x2: X0, y2: Y1, class: 'dg-ink' }, svg);
    [500, 400, 300, 200].forEach(hh => { D.h('line', { x1: X0 - 5, y1: Y(hh), x2: X1, y2: Y(hh), class: 'dg-grid' }, svg); D.h('text', { x: X0 - 8, y: Y(hh) + 4, class: 'dg-label-mono', 'text-anchor': 'end' }, svg, hh + ' km'); });
    for (let y = 2024; y <= 2026; y++) for (const m of [0, 6]) { const t = Date.UTC(y, m, 1); if (t < t0 || t > tMax) continue; D.h('line', { x1: X(t), y1: Y1, x2: X(t), y2: Y1 + 5, class: 'dg-ink' }, svg); D.h('text', { x: X(t), y: Y1 + 20, class: 'dg-label-mono', 'text-anchor': 'middle' }, svg, (m ? 'juil. ' : 'janv. ') + y); }
    if (p.mode === 'reveal' || p.mode === 'rate') p.pari = false;
    const vis = p.pari === false ? tEnd : t0 + (p.visibleJours || 180) * DAY;
    const line = D.h('path', { class: 'dg-curve' }, svg);
    const pts = s.map(q => [X(q.t), Y(q.h), q.t]);
    const end = D.h('g', { hidden: true }, svg);
    D.h('line', { x1: X(tEnd), y1: Y0, x2: X(tEnd), y2: Y1, class: 'dg-dash' }, end);
    D.h('text', { x: X(tEnd) + 6, y: Y0 + 14, class: 'dg-label' }, end, 'dernier TLE publié');
    const mk = D.h('g', { class: 'dg-obj is-current' }, svg);
    D.h('line', { x1: 0, y1: Y0, x2: 0, y2: Y1, class: 'dg-mine-line' }, mk);
    D.h('circle', { cx: 0, cy: Y1, r: 8, class: 'dg-handle' }, mk);
    D.h('text', { x: 6, y: Y0 + 34, class: 'dg-label' }, mk, 'ton pari');
    let shown = vis, guess = Date.UTC(2026, 11, 1), revealed = p.pari === false;
    const sl = D.slider(ctx.controls, { label: 'Ton pari : date de rentrée', min: 0, max: Math.round((tMax - t0) / DAY), step: 1, value: Math.round((guess - t0) / DAY), format: v => dfmt(t0 + v * DAY) });
    sl.on(v => { guess = t0 + v * DAY; draw(); });
    D.drag(svg, mk, q => { guess = T(q.x); sl.set(Math.round((guess - t0) / DAY), true); draw(); });
    function state() { return { guess, real: tEnd, errDays: (guess - tEnd) / DAY, revealed, t: shown, h: G.altitudeAt(s, shown) }; }
    function draw() {
      const vp = pts.filter(q => q[2] <= shown);
      D.attr(line, { d: vp.length ? 'M' + vp.map(q => D.pt(q[0], q[1])).join('L') : '' });
      D.attr(mk, { transform: `translate(${X(guess).toFixed(1)},0)` });
      end.hidden = !revealed;
      const st = state();
      let html = `<span>Données affichées jusqu’au ${dfmt(shown)} : altitude moyenne ${D.val(st.h, 0, 'km', 'GLDecay.altitudeAt', ['GL_TLES', new Date(shown).toISOString().slice(0, 10)], { src: 'celestrak' })}</span><span>Ton pari : ${dfmt(guess)}</span>`;
      if (p.mode === 'rate' && window.GLDecay.descentRate) { const r = G.descentRate(s, shown); if (isFinite(r)) html += `<span>Vitesse de descente à cette date : ${D.val(Math.abs(r), 2, 'km/jour', 'GLDecay.descentRate', ['GL_TLES', new Date(shown).toISOString().slice(0, 10)], { src: 'celestrak' })}</span>`; }
      if (revealed) html += `<span>Dernier TLE publié : ${dfmt(tEnd)} ; écart de ton pari : ${D.fmt(Math.abs(st.errDays), 0)} jours ${st.errDays > 0 ? 'trop tard' : 'trop tôt'}</span>`;
      ctx.readoutHtml(html);
      ctx.emit(st);
    }
    draw();
    return { state, set(q) { if (q.pari === false) { revealed = true; shown = tEnd; draw(); } }, reveal() { revealed = true; return D.tween(shown, tEnd, 1600, v => { shown = v; draw(); }, u => u); } };
  });
})(window.GLDiagram);
