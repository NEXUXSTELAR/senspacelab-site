/* SenSpaceLab v8 — diagrams of the lessons E6 to E9 (data/cours-e2.js), on the GLDiagram API of js/ui/diagram/core.js:
 * register(name, factory(ctx, params) -> { state, set, reveal }). Every number comes from a tested engine and carries
 * the mark C (or H for a hypothesis chosen by the reader, S for a sourced constant).
 *   aisFootprint    E6 : the satellite's footprint over the sea, ships in view, one strip of AIS slots with collisions
 *   impactChain     E7 : six indicators to place as output, outcome or impact (OECD DAC glossary)
 *   cloudRevisit    E7 : passes of an imager over sixty days, cloudy ones lost, useful revisit = revisit / p_clear
 *   deorbitRule     E8 : altitude against years after release (GLFinVie on GLLifetime), lines of the 5- and 25-year rules
 *   methodWindow    E9 : the real decay of GaindéSat-1A, a descent rate measured over a window you choose
 * Needs GLDiagram and, depending on the diagram, GLAis, GLImpact, GLFinVie (+ GLLifetime), GLDecay and GL_TLES.
 * Classic script, file:// friendly. */
(function (root) {
  'use strict';
  const D = root.GLDiagram;
  if (!D) return;
  const INK3 = 'var(--ink-3)', KO = 'var(--ko)', MINE = 'var(--mine)';
  const clear = g => { while (g.firstChild) g.firstChild.remove(); };
  const H = (x, digits, unit, note) => (root.GLMarks ? root.GLMarks.html(D.fmt(x, digits) + (unit ? ' ' + unit : ''), { mark: 'H', note }) : `<span class="gl-val">${D.esc(D.fmt(x, digits) + (unit ? ' ' + unit : ''))}</span>`);
  const S = (text, src) => (root.GLMarks ? root.GLMarks.html(text, { mark: 'S', src }) : `<span class="gl-val">${D.esc(text)}</span>`);

  /* ------------------------------------------------------------------ aisFootprint (E6) */
  D.register('aisFootprint', (ctx, p) => {
    const A = root.GLAis, P = root.GLPhysics;
    let h = p.h || 600, density = p.density || 1, report = p.report || 'a14';
    const sweep = p.sweep || [300, 900];
    const W = 760, HH = 390, CX = 380, TOP = 150, RP = 760, K = RP / P.C.R_EARTH;   // true scale: 1 km = K px
    const svg = ctx.svgBox(W, HH, 'Un satellite au-dessus de la mer : la zone qu’il voit, les navires qu’elle contient, et une bande d’intervalles AIS où les messages se chevauchent.');
    const g = D.h('g', {}, svg);
    const sl = D.slider(ctx.controls, { label: 'Altitude du satellite', min: 300, max: 900, step: 10, value: h, unit: 'km' });
    sl.on(v => { h = v; draw(); });
    D.choice(ctx.controls, 'Navires en mer (hypothèse)', [[0.5, 'Peu'], [1, 'Moyen'], [2, 'Beaucoup']], density, v => { density = v; draw(); });
    D.choice(ctx.controls, 'Émetteurs', [['a14', 'Classe A, 10 s'], ['bcs', 'Classe B, 30 s']], report, v => { report = v; draw(); });
    // ship positions along the surface: fixed angles (seeded), the drawing does not jump when the altitude moves
    const angles = (n, seed) => { const s = A.sampleSlots(n, 600, seed), out = []; s.forEach((c, i) => { for (let k = 0; k < c; k++) out.push(-25 + 50 * (i + 0.5 + k * 0.3) / 600); }); return out; };
    function state() {
      const q = A.pass({ hKm: h, density, report });
      return { h, density, report, ships: q.ships, load: q.load, pClear: q.pClear, pct: 100 * q.pClear, detect: q.detect, visibleS: q.visibleS, messages: q.messages };
    }
    function draw() {
      const s = state(); clear(g);
      const cy = TOP + RP, lam = P.footprintDeg(h, 0);
      const surf = a => [CX + RP * Math.sin(a * D.D2R), cy - RP * Math.cos(a * D.D2R)];
      const [ex1, ey1] = surf(26);
      D.h('path', { d: D.arcPath(CX, cy, RP, -26, 26) + `L${ex1},${ey1 + 8}L${2 * CX - ex1},${ey1 + 8}Z`, class: 'dg-earth' }, g);
      D.h('path', { d: D.arcPath(CX, cy, RP, -Math.min(26, lam), Math.min(26, lam)), style: `fill:none;stroke:${MINE};stroke-width:5;stroke-linecap:round` }, g);
      const sy = TOP - h * K;
      const [lx, ly] = surf(-lam), [rx, ry] = surf(lam);
      D.h('line', { x1: CX, y1: sy, x2: lx, y2: ly, class: 'dg-dash' }, g);
      D.h('line', { x1: CX, y1: sy, x2: rx, y2: ry, class: 'dg-dash' }, g);
      for (const a of angles(Math.round(28 * density), 7)) {
        const [x, y] = surf(a), inside = Math.abs(a) <= lam;
        D.h('circle', { cx: x, cy: y - 4, r: 3.2, class: inside ? 'dg-ink-fill' : 'dg-boat' }, g);
      }
      const sat = D.h('g', { class: 'dg-obj is-current' }, g);
      D.h('rect', { x: CX - 9, y: sy - 7, width: 18, height: 14, class: 'dg-ink-box-fill' }, sat);
      D.h('text', { x: CX + 16, y: sy + 4, class: 'dg-label' }, sat, D.fmt(h, 0) + ' km');
      D.h('text', { x: CX, y: TOP + 30, class: 'dg-caption', 'text-anchor': 'middle' }, g, 'zone vue par le satellite : navires pleins');
      // one thirtieth of the frame on each channel: the toy strip (seeded), the true share is the readout
      const n = 75, x0 = 92, cw = (W - x0 - 20) / n, per = s.messages / 2 / 30;
      [['AIS 1', 11], ['AIS 2', 23]].forEach(([lab, seed], row) => {
        const y = 268 + row * 42, counts = A.sampleSlots(Math.round(per), n, seed);
        D.h('text', { x: x0 - 10, y: y + 16, class: 'dg-label-mono', 'text-anchor': 'end' }, g, lab);
        counts.forEach((c, i) => {
          const x = x0 + i * cw;
          if (!c) { D.h('rect', { x: x + 0.5, y, width: cw - 1, height: 24, class: 'dg-ink-box', style: 'stroke:var(--line)' }, g); return; }
          if (c === 1) { D.h('rect', { x: x + 0.5, y, width: cw - 1, height: 24, class: 'dg-bar-ok' }, g); return; }
          D.h('rect', { x: x + 0.5, y, width: cw - 1, height: 24, style: `fill:${KO};opacity:0.8` }, g);
          D.h('line', { x1: x + 1, y1: y + 2, x2: x + cw - 1, y2: y + 22, class: 'dg-hatch', style: 'stroke:var(--surface)' }, g);
        });
      });
      D.h('text', { x: x0, y: 254, class: 'dg-caption' }, g, 'Deux secondes de trame sur chaque voie : vert, un message seul ; rouge barré, collision');
      D.h('text', { x: x0, y: 370, class: 'dg-caption' }, g, 'Tirage d’illustration. La part exacte est calculée dans la ligne du dessous.');
      const args = ['shipsInView(' + h + ', ' + density + ')', report];
      ctx.readoutHtml(`<span>Navires en vue : ${D.val(s.ships, 0, '', 'GLAis.shipsInView', [h, density], { note: 'densité choisie par toi (hypothèse H)' })}</span>`
        + `<span>Messages sans collision : ${D.val(s.pct, 1, '%', 'GLAis.pClear', args, { note: 'intervalles indépendants d’un groupe de navires à l’autre ; effet de capture non compté' })}</span>`
        + `<span>Navire entendu au moins une fois pendant un passage de ${D.fmt(s.visibleS / 60, 1)} min : ${D.val(100 * s.detect, 0, '%', 'GLAis.detectProb', args.concat(['visibleS']))}</span>`);
      ctx.emit(s);
    }
    draw();
    return {
      state,
      set(q) { if (q.h != null) { h = q.h; sl.set(h, true); } if (q.density != null) density = q.density; draw(); },
      reveal() { return D.tween(sweep[0], sweep[1], 2200, v => { h = Math.round(v / 10) * 10; sl.set(h, true); draw(); }, u => u); },
    };
  });

  /* ------------------------------------------------------------------ impactChain (E7) */
  const COLS = [['output', 'Réalisation'], ['outcome', 'Effet'], ['impact', 'Impact']];
  const ROWS = [
    ['Cartes des cultures livrées à chaque saison', 'output'],
    ['Images sans nuage reçues sur le bassin arachidier', 'output'],
    ['Services agricoles qui planifient avec la carte', 'outcome'],
    ['Estimation des récoltes publiée plus tôt', 'outcome'],
    ['Revenus des producteurs', 'impact'],
    ['Insécurité alimentaire dans les zones suivies', 'impact'],
  ];
  D.register('impactChain', (ctx, p) => {
    const rows = p.rows || ROWS;
    const placed = rows.map(() => null);
    // stacked rows (the indicator on one line, its three choices under it): readable from a phone to a wide screen
    const W = 760, RH = 76, Y0 = 6, CW = 226, GAP = 11, HH = Y0 + rows.length * RH;
    const svg = ctx.svgBox(W, HH, 'Six indicateurs, chacun à classer en réalisation, effet ou impact.');
    const g = D.h('g', {}, svg);
    function state() {
      const correct = placed.filter((c, i) => c === rows[i][1]).length;
      return { placed: placed.filter(Boolean).length, correct, total: rows.length, done: correct === rows.length };
    }
    function pick(i, col) {
      placed[i] = col; draw();
      const b = g.querySelector(`[data-cell="${i}-${col}"]`); if (b && b.focus) b.focus();   // keyboard focus survives the redraw
    }
    function draw() {
      clear(g);
      rows.forEach(([lab, truth], i) => {
        const y = Y0 + i * RH;
        D.h('text', { x: 10, y: y + 20, class: 'dg-caption', style: 'fill:var(--ink)' }, g, lab);
        if (placed[i]) D.h('text', { x: W - 10, y: y + 20, class: 'dg-verdict-text', 'text-anchor': 'end' }, g, placed[i] === truth ? 'juste' : 'à revoir');
        COLS.forEach(([id, colLab], j) => {
          const x = 10 + j * (CW + GAP), on = placed[i] === id;
          const b = D.h('g', { class: 'dg-zone' + (on ? ' is-current' : ''), role: 'button', tabindex: 0, 'data-cell': i + '-' + id, 'aria-pressed': String(on), 'aria-label': lab + ' : ' + colLab }, g);
          D.h('rect', { x, y: y + 30, width: CW, height: 34, rx: 6, class: 'dg-ink-box-fill', style: on ? `stroke:${MINE};stroke-width:3` : 'stroke:var(--line-strong)' }, b);
          D.h('text', { x: x + CW / 2, y: y + 52, class: 'dg-zone-label', 'text-anchor': 'middle', style: on ? 'font-weight:600' : '' }, b, colLab);
          b.addEventListener('click', () => pick(i, id));
          b.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(i, id); } });
        });
      });
      const s = state();
      ctx.readoutHtml(`<span>Placés : ${s.placed} sur ${s.total}</span><span>Bien placés : ${s.correct} sur ${s.total}</span>`);
      ctx.emit(s);
    }
    draw();
    return { state, set() { draw(); }, reveal() { rows.forEach((r, i) => { placed[i] = r[1]; }); draw(); } };
  });

  /* ------------------------------------------------------------------ cloudRevisit (E7) */
  D.register('cloudRevisit', (ctx, p) => {
    const I = root.GLImpact;
    const revisitH = p.revisitH || 120, days = p.days || 60;
    let pc = p.p != null ? p.p : 0.5;
    const W = 760, HH = 230, X0 = 40, X1 = 730, Y = 120;
    const svg = ctx.svgBox(W, HH, 'Soixante jours de passages d’un satellite d’imagerie : images claires et images perdues sous les nuages.');
    const g = D.h('g', {}, svg);
    const sl = D.slider(ctx.controls, { label: 'Probabilité de ciel clair à un passage', min: 0.1, max: 1, step: 0.05, value: pc, digits: 2 });
    sl.on(v => { pc = v; draw(); });
    function state() { const u = I.usefulRevisit(revisitH, pc); return { p: pc, useful: u, usefulDays: u / 24 }; }
    function draw() {
      const s = state(); clear(g);
      const X = d => X0 + d / days * (X1 - X0);
      D.h('line', { x1: X0, y1: Y, x2: X1, y2: Y, class: 'dg-ink' }, g);
      for (let d = 0; d <= days; d += 10) { D.h('line', { x1: X(d), y1: Y, x2: X(d), y2: Y + 6, class: 'dg-ink' }, g); D.h('text', { x: X(d), y: Y + 24, class: 'dg-label-mono', 'text-anchor': 'middle' }, g, 'j' + d); }
      const n = Math.floor(days * 24 / revisitH);
      let clearN = 0;
      for (let k = 0; k <= n; k++) {
        const x = X(k * revisitH / 24), ok = Math.floor((k + 1) * pc + 1e-9) > Math.floor(k * pc + 1e-9);
        if (ok) { clearN++; D.h('circle', { cx: x, cy: Y - 30, r: 9, class: 'dg-bar-ok' }, g); D.h('line', { x1: x, y1: Y - 21, x2: x, y2: Y, class: 'dg-thin' }, g); }
        else { D.h('path', { d: `M${x - 14},${Y - 24}a8,8 0 0 1 8,-10a10,10 0 0 1 16,2a7,7 0 0 1 4,8z`, class: 'dg-bar-down' }, g); D.h('line', { x1: x - 8, y1: Y - 20, x2: x + 8, y2: Y - 36, class: 'dg-hatch' }, g); }
      }
      D.h('text', { x: X0, y: 40, class: 'dg-caption' }, g, `${clearN} images utiles sur ${n + 1} passages (rond : ciel clair ; nuage barré : image perdue)`);
      D.h('text', { x: X0, y: HH - 20, class: 'dg-caption' }, g, 'Passages réguliers dessinés ; une vraie saison des pluies groupe les nuages.');
      ctx.readoutHtml(`<span>Revisite : ${S(D.fmt(revisitH / 24, 0) + ' jours', 'sentiwiki-s2')}</span>`
        + `<span>Ciel clair : ${H(pc, 2, '', 'probabilité choisie par toi')}</span>`
        + `<span>Revisite utile : ${D.val(s.usefulDays, 1, 'jours', 'GLImpact.usefulRevisit', [revisitH, pc], { note: 'revisite ÷ probabilité de ciel clair, puis heures → jours' })}</span>`);
      ctx.emit(s);
    }
    draw();
    return { state, set(q) { if (q.p != null) { pc = q.p; sl.set(pc, true); } draw(); }, reveal() { return D.tween(1, 0.2, 1800, v => { pc = Math.round(v * 20) / 20; sl.set(pc, true); draw(); }, u => u); } };
  });

  /* ------------------------------------------------------------------ deorbitRule (E8) */
  D.register('deorbitRule', (ctx, p) => {
    const F = root.GLFinVie, L = root.GLLifetime;
    let h0 = p.h || 500, solar = p.solar || 'moyen';
    const sweep = p.sweep || [400, 650];
    const W = 760, HH = 390, X0 = 70, X1 = 730, Y0 = 24, Y1 = 330, YMAX = 30, HMAX = 720, HMIN = 150;
    const X = y => X0 + Math.min(YMAX, y) / YMAX * (X1 - X0), Y = hk => Y0 + (HMAX - hk) / (HMAX - HMIN) * (Y1 - Y0);
    const svg = ctx.svgBox(W, HH, 'Altitude d’un CubeSat sans propulsion au fil des années, avec les limites de 5 et 25 ans après la mission.');
    const g = D.h('g', {}, svg);
    const sl = D.slider(ctx.controls, { label: 'Altitude au départ', min: 300, max: 700, step: 10, value: h0, unit: 'km' });
    sl.on(v => { h0 = v; draw(); });
    D.choice(ctx.controls, 'Soleil', Object.keys(L.SCENARIOS).map(k => [k, L.SCENARIOS[k].label]), solar, v => { solar = v; draw(); });
    function state() { const years = F.lifetimeYears(h0, solar); return { h: h0, solar, years, ok5: years <= 5, ok25: years <= 25, extra: F.extrapolated(h0) }; }
    function draw() {
      const s = state(); clear(g);
      D.h('rect', { x: X0, y: Y(HMAX), width: X1 - X0, height: Y(500) - Y(HMAX), style: 'fill:var(--surface-2)' }, g);
      D.h('text', { x: X0 + 120, y: Y(500) - 10, class: 'dg-caption' }, g, 'au-dessus de 500 km : le modèle est extrapolé');
      D.h('line', { x1: X0, y1: Y1, x2: X1, y2: Y1, class: 'dg-ink' }, g);
      D.h('line', { x1: X0, y1: Y0, x2: X0, y2: Y1, class: 'dg-ink' }, g);
      [200, 300, 400, 500, 600, 700].forEach(hk => { D.h('line', { x1: X0 - 5, y1: Y(hk), x2: X1, y2: Y(hk), class: 'dg-grid' }, g); D.h('text', { x: X0 - 8, y: Y(hk) + 4, class: 'dg-label-mono', 'text-anchor': 'end' }, g, hk + ' km'); });
      for (let y = 0; y <= YMAX; y += 5) D.h('text', { x: X(y), y: Y1 + 20, class: 'dg-label-mono', 'text-anchor': 'middle' }, g, y + ' ans');
      [[5, 'règle des 5 ans'], [25, 'règle des 25 ans']].forEach(([yr, lab]) => { D.h('line', { x1: X(yr), y1: Y0, x2: X(yr), y2: Y1, class: 'dg-mine-line', style: 'stroke-dasharray:6 4' }, g); D.h('text', { x: X(yr) + 6, y: Y0 + 34, class: 'dg-label' }, g, lab); });
      const c = F.curve(h0, solar, YMAX, 20);
      D.h('path', { d: 'M' + c.map(q => D.pt(X(q.years), Y(Math.max(HMIN, q.hKm)))).join('L'), class: 'dg-curve', style: 'stroke-width:3' }, g);
      if (s.years < YMAX) { D.h('circle', { cx: X(s.years), cy: Y(180), r: 6, class: 'dg-handle' }, g); D.h('text', { x: X(s.years) + 8, y: Y(180) - 8, class: 'dg-label' }, g, 'rentrée'); }
      else D.h('text', { x: X1 - 6, y: Y(Math.max(HMIN + 20, c[c.length - 1].hKm)) - 10, class: 'dg-label', 'text-anchor': 'end' }, g, 'encore en orbite après 30 ans');
      const yearsTxt = s.years >= F.MAX_YEARS ? 'plus de 100 ans' : null;
      ctx.readoutHtml(`<span>Temps en orbite : ${yearsTxt ? D.esc(yearsTxt) : D.val(s.years, 1, 'ans', 'GLFinVie.lifetimeYears', [h0, solar], { note: s.extra ? 'extrapolé : départ au-dessus de 500 km' : 'modèle SWS, B ajusté sur GaindéSat-1A' })}</span>`
        + `<span>Règle des 5 ans ${S('(FCC, ESA)', 'fcc-5ans')} : ${s.ok5 ? 'respectée' : 'non respectée'}</span>`
        + `<span>Règle des 25 ans ${S('(ISO 24113)', 'iso-24113-stokes')} : ${s.ok25 ? 'respectée' : 'non respectée'}</span>`);
      ctx.emit(s);
    }
    draw();
    return { state, set(q) { if (q.h != null) { h0 = q.h; sl.set(h0, true); } if (q.solar) solar = q.solar; draw(); }, reveal() { return D.tween(sweep[0], sweep[1], 2200, v => { h0 = Math.round(v / 10) * 10; sl.set(h0, true); draw(); }, u => u); } };
  });

  /* ------------------------------------------------------------------ methodWindow (E9) */
  D.register('methodWindow', (ctx, p) => {
    const G = root.GLDecay, s = G.series(root.GL_TLES), DAY = 86400000;
    const t0 = s[0].t, tEnd = s[s.length - 1].t, d0 = Math.ceil(t0 / DAY) * DAY, spanD = Math.floor((tEnd - d0) / DAY);   // dates at 0 h UTC
    let t = p.date ? Date.parse(p.date) : Date.UTC(2025, 11, 15), w = p.w || 7;
    const W = 760, HH = 380, X0 = 60, X1 = 730, Y0 = 20, Y1 = 320, HMAX = 520, HMIN = 150;
    const X = tt => X0 + (tt - t0) / (tEnd - t0) * (X1 - X0), Y = hk => Y0 + (HMAX - hk) / (HMAX - HMIN) * (Y1 - Y0);
    const dfmt = tt => new Date(tt).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
    const iso = tt => new Date(tt).toISOString().slice(0, 10);
    const svg = ctx.svgBox(W, HH, 'Altitude moyenne de GaindéSat-1A tirée de ses éléments orbitaux publiés, et la fenêtre de calcul de la vitesse de descente.');
    const g = D.h('g', {}, svg);
    const sd = D.slider(ctx.controls, { label: 'Date', min: 0, max: spanD, step: 1, value: Math.round((t - d0) / DAY), format: v => dfmt(d0 + v * DAY) });
    sd.on(v => { t = d0 + v * DAY; draw(); });
    const sw = D.slider(ctx.controls, { label: 'Fenêtre de calcul', min: 1, max: 90, step: 1, value: w, unit: 'jours' });
    sw.on(v => { w = v; draw(); });
    function state() { return { t, w, h: G.altitudeAt(s, t), rate: G.descentRate(s, t, w), rate7: G.descentRate(s, t, 7), n: s.filter(q => Math.abs(q.t - t) <= w * DAY / 2).length }; }
    function draw() {
      const st = state(); clear(g);
      const a = Math.max(t0, t - w * DAY / 2), b = Math.min(tEnd, t + w * DAY / 2);
      D.h('rect', { x: X(a), y: Y0, width: Math.max(2, X(b) - X(a)), height: Y1 - Y0, style: 'fill:var(--tint-soft)' }, g);
      D.h('line', { x1: X0, y1: Y1, x2: X1, y2: Y1, class: 'dg-ink' }, g);
      D.h('line', { x1: X0, y1: Y0, x2: X0, y2: Y1, class: 'dg-ink' }, g);
      [500, 400, 300, 200].forEach(hk => { D.h('line', { x1: X0 - 5, y1: Y(hk), x2: X1, y2: Y(hk), class: 'dg-grid' }, g); D.h('text', { x: X0 - 8, y: Y(hk) + 4, class: 'dg-label-mono', 'text-anchor': 'end' }, g, hk + ' km'); });
      for (const [yy, m] of [[2024, 9], [2025, 0], [2025, 4], [2025, 8], [2026, 0]]) { const tt = Date.UTC(yy, m, 1); D.h('text', { x: X(tt), y: Y1 + 20, class: 'dg-label-mono', 'text-anchor': 'middle' }, g, ['janv.', '', '', '', 'mai', '', '', '', 'sept.', 'oct.'][m] + ' ' + yy); }
      for (const q of s) D.h('circle', { cx: X(q.t), cy: Y(q.h), r: 1.8, class: 'dg-ink-fill' }, g);
      D.h('line', { x1: X(a), y1: Y(G.altitudeAt(s, a)), x2: X(b), y2: Y(G.altitudeAt(s, b)), style: `stroke:${MINE};stroke-width:3` }, g);
      const mk = D.h('g', { class: 'dg-obj is-current' }, g);
      D.h('line', { x1: X(t), y1: Y0, x2: X(t), y2: Y1, class: 'dg-mine-line' }, mk);
      D.h('circle', { cx: X(t), cy: Y1, r: 8, class: 'dg-handle' }, mk);
      D.drag(svg, mk, q => { const tt = t0 + (Math.min(X1, Math.max(X0, q.x)) - X0) / (X1 - X0) * (tEnd - t0); t = d0 + Math.max(0, Math.min(spanD, Math.round((tt - d0) / DAY))) * DAY; sd.set(Math.round((t - d0) / DAY), true); draw(); });
      D.h('text', { x: X0 + 10, y: Y1 - 12, class: 'dg-caption' }, g, 'points : un jeu d’éléments orbitaux publié ; trait : la pente mesurée sur la fenêtre');
      const S0 = 'series(GL_TLES)';
      ctx.readoutHtml(`<span>Le ${dfmt(t)}, fenêtre de ${w} jours (${st.n} TLE dedans) : ${D.val(st.rate, 3, 'km/jour', 'GLDecay.descentRate', [S0, iso(t), w], { src: 'celestrak' })}</span>`
        + `<span>Même date, fenêtre de 7 jours : ${D.val(st.rate7, 3, 'km/jour', 'GLDecay.descentRate', [S0, iso(t), 7], { src: 'celestrak' })}</span>`);
      ctx.emit(st);
    }
    draw();
    return { state, set(q) { if (q.w != null) { w = q.w; sw.set(w, true); } draw(); }, reveal() { return D.tween(1, 90, 2200, v => { w = Math.round(v); sw.set(w, true); draw(); }, u => u); } };
  });
})(window);
