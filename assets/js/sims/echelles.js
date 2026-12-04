/* Simulation: "Les échelles" — the Earth shrunk to a 22 cm football. The student pulls a point up from the ball
 * (mouse, touch or keyboard) to place the ISS, a geostationary satellite and the Moon, then a dimension line ("cote")
 * shows the true scaled distance. Continuous logarithmic zoom, "vraie échelle" tour from the ball to the Moon.
 * Engine: GLEchelles (core/echelles.js, tests/unit/echelles.test.js) on top of GLPhysics.
 * Colours come from the CSS tokens of base.css (read at draw time), never hard-coded. */
(function () {
  'use strict';
  const E = window.GLEchelles, S = window.GLSim;
  const $ = s => document.querySelector(s);
  const NB = String.fromCharCode(0xa0);
  const NNB = new RegExp(String.fromCharCode(0x202f), 'g');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const num = (x, d) => S.fmt(x, d).replace(NNB, NB);
  const numMax = (x, d) => new Intl.NumberFormat('fr-FR', { maximumFractionDigits: d }).format(x).replace(/\s/g, NB);
  const len = m => { const u = E.unitFor(m); return num(u.value, u.decimals) + NB + u.unit; };
  const lenRuler = m => { const u = E.unitFor(m); return numMax(u.value, 2) + NB + u.unit; };
  const km = x => num(Math.round(x), 0) + NB + 'km';
  const fr = s => s.replace(/ ([:;!?])/g, NB + '$1');

  const ORDER = ['iss', 'geo', 'lune'];
  const NAME = {
    iss: { short: 'ISS', of: 'de l\'ISS', label: 'Hauteur de l\'ISS au-dessus du ballon' },
    geo: { short: 'géostationnaire', of: 'du satellite géostationnaire', label: 'Hauteur du satellite géostationnaire au-dessus du ballon' },
    lune: { short: 'Lune', of: 'de la Lune', label: 'Distance de la Lune au centre du ballon' },
  };
  const GEO_KM = E.OBJECTS.geo.km, MOON_R = E.toBall(E.OBJECTS.lune.radiusKm);
  const list = [
    { id: 'iss', title: 'Place l\'ISS au-dessus du ballon', hint: fr('Elle vole à environ 400 km d\'altitude. Il faut viser à 30 % près.'), points: 10 },
    { id: 'geo', title: 'Place le satellite géostationnaire', hint: fr(`Celui que vise une parabole de télé, à ${km(GEO_KM)} d'altitude. À 30 % près.`), points: 20 },
    { id: 'lune', title: 'Place la Lune', hint: fr('À 384 400 km de la Terre, de centre à centre. À 30 % près.'), points: 20 },
  ];
  const ch = S.challenges('echelles', list, $('[data-challenges]'));

  // ---- computed figures in the explanations
  const K = {
    rkm: num(E.R_EARTH, 0), cmkm: num(Math.round(E.toReal(0.01)), 0), iss: len(E.scaled('iss')), geokm: num(Math.round(GEO_KM), 0),
    geo: len(E.scaled('geo')), gps: len(E.toBall(20200)), lune: len(E.scaled('lune')), lunediam: len(2 * MOON_R),
  };
  // the explanations live in <template> elements (peek): fill their content too
  const inAll = sel => [...document.querySelectorAll(sel), ...[...document.querySelectorAll('template')].flatMap(t => [...t.content.querySelectorAll(sel)])];
  inAll('[data-k]').forEach(el => { el.textContent = K[el.dataset.k] || ''; });
  $('[data-scale-note]').textContent = fr(`Échelle : 1 cm sur le ballon représente ${K.cmkm} km en vrai.`);
  const M = fr(`Ballon de 22 cm de diamètre pour une Terre de rayon moyen ${K.rkm} km : 1 cm sur le ballon = ${K.cmkm} km. ISS à environ 400 km d'altitude (NASA). Lune à 384 400 km de centre à centre, rayon 1 737,4 km (NASA). L'altitude géostationnaire (${K.geokm} km) est calculée : c'est l'orbite circulaire dont la période vaut un jour sidéral (GM et rayon équatorial WGS-84). Les altitudes sont mesurées depuis la surface du ballon, la distance de la Lune depuis son centre. Un essai est réussi s'il tombe à 30 % près de la vraie distance. Calculs vérifiés par des tests automatiques.`);
  inAll('[data-method]').forEach(el => { el.textContent = M; });

  // ---- state
  const MIN_A = 0.0002;                           // 0,2 mm above the surface
  const MAX_A = E.scaled('lune') * 1.6;           // a little beyond the Moon
  let ctlE = null;
  const st = { obj: 'iss', h: { iss: null, geo: null, lune: null }, tries: {}, ppm: 0, target: 0, tour: false, tourT: 1, b: { min: 50, max: 20000 } };
  const cv = $('[data-ech-canvas]'), handle = $('[data-ech-handle]');
  let fit = null, need = true;
  const dirty = () => { need = true; };
  fit = S.fitCanvas(cv, () => { if (fit) { recompute(); dirty(); } });
  const ctx = fit.ctx;

  // ---- layout: the ball sits at the bottom, its north pole on the axis; base = screen y of the north pole
  function layAt(ppm) {
    const W = fit.size.w, H = fit.size.h, phone = W < 560;
    const top = phone ? 60 : 66, rpx = E.BALL_R * ppm;
    const base = H - 64 - Math.min(2 * rpx, H * 0.28);
    return { W, H, top, base, rpx, ax: Math.round(W * (phone ? 0.36 : 0.4)), hd: base - top };
  }
  const lay = () => layAt(st.ppm);
  const yOf = (L, h) => L.base - (h - E.BALL_R) * st.ppm;
  const hOf = (L, y) => E.BALL_R + (L.base - y) / st.ppm;
  /** Zoom (px per metre) showing `span` metres above the surface over `frac` of the drawing height. */
  function fitTo(span, frac) {
    let p = st.ppm || 300;
    for (let i = 0; i < 8; i++) p = E.fitPpm(span, layAt(p).hd * frac);
    return p;
  }
  function recompute() {
    if (!fit.size.h) return;
    const far = E.scaled('lune') + MOON_R - E.BALL_R;
    st.b = { min: fitTo(far, 0.94), max: fitTo(E.scaled('iss'), 0.45) };
    if (!st.ppm) st.ppm = st.target = fitTo(1, 0.9);
    st.ppm = clampP(st.ppm); st.target = clampP(st.target);
  }
  const clampP = p => Math.min(st.b.max, Math.max(st.b.min, p));
  function setZoom(p, animate) {
    st.target = clampP(p);
    if (!animate || reduce) st.ppm = st.target;
    if (st.tour) st.tourT = 1;
    dirty();
  }

  // ---- colours from the tokens
  function colours() {
    const cs = getComputedStyle(document.documentElement), g = n => cs.getPropertyValue(n).trim();
    return { ink: g('--ink'), ink2: g('--ink-2'), ink3: g('--ink-3'), line: g('--line'), line2: g('--line-2'), sheet: g('--sheet'), bg2: g('--bg-2'), lat: g('--mine'), green: g('--ok') || g('--green') };
  }

  // ---- drawing primitives
  function arrow(x, y, dir, c) { // tip at (x, y); dir = -1 points up, +1 points down
    ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 3.5, y - dir * 8); ctx.lineTo(x + 3.5, y - dir * 8); ctx.closePath(); ctx.fill();
  }
  function label(x, y, text, c, align, C, bold) { // text: a string or an array of lines
    const lines = Array.isArray(text) ? text : [text], lh = 16;
    ctx.font = `${bold ? 600 : 500} 13px "Plex Mono", Consolas, monospace`;
    const w = Math.max(...lines.map(t => ctx.measureText(t).width)), x0 = align === 'right' ? x - w : x, y0 = y - (lines.length - 1) * lh / 2;
    ctx.fillStyle = C.sheet; ctx.fillRect(x0 - 4, y0 - 10, w + 8, 20 + (lines.length - 1) * lh);
    ctx.fillStyle = c; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    lines.forEach((t, i) => ctx.fillText(t, x0, y0 + i * lh + 0.5));
  }
  /** Technical dimension line: extension lines from the axis, arrowheads, value. side = +1 right, -1 left. */
  function cote(L, x, yRef, yTop, text, c, side, C) {
    ctx.save(); ctx.strokeStyle = c; ctx.lineWidth = 1; ctx.setLineDash([]);
    for (const y of [yRef, yTop]) if (y > -10 && y < L.H + 10) { ctx.beginPath(); ctx.moveTo(L.ax + side * 6, y); ctx.lineTo(x + side * 6, y); ctx.stroke(); }
    const d = yRef - yTop, a = Math.max(yTop, -10), b = Math.min(yRef, L.H + 10);
    if (d >= 22) {
      ctx.beginPath(); ctx.moveTo(x, b); ctx.lineTo(x, a); ctx.stroke();
      if (yTop > -10) arrow(x, yTop, -1, c);
      if (yRef < L.H + 10) arrow(x, yRef, 1, c);
    } else { // short: arrows outside, pointing in
      ctx.beginPath(); ctx.moveTo(x, yTop - 18); ctx.lineTo(x, yRef + 18); ctx.stroke();
      arrow(x, yTop, 1, c); arrow(x, yRef, -1, c);
    }
    const ly = d >= 40 ? Math.min(Math.max((a + b) / 2, L.top + 12), L.base - 12) : Math.max(yTop - 30, L.top + 12);
    label(x + side * 10, ly, text, c, side > 0 ? 'left' : 'right', C, true);
    ctx.restore();
  }
  function football(cx, cy, r, C) {
    ctx.save();
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fillStyle = C.sheet; ctx.fill();
    ctx.clip();
    const P = (x, y, rr, rot) => Array.from({ length: 5 }, (_, i) => { const t = rot + i * Math.PI * 2 / 5; return [x + rr * Math.cos(t), y + rr * Math.sin(t)]; });
    const poly = (pts, fill) => { ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath(); if (fill) { ctx.globalAlpha = 0.16; ctx.fillStyle = C.ink; ctx.fill(); ctx.globalAlpha = 1; } ctx.stroke(); };
    ctx.strokeStyle = C.ink2; ctx.lineWidth = Math.max(1, Math.min(1.6, r / 40));
    const up = -Math.PI / 2, centre = P(cx, cy, r * 0.3, up);
    poly(centre, true);
    const outer = [];
    for (let i = 0; i < 5; i++) {
      const t = up + Math.PI / 5 + i * Math.PI * 2 / 5, d = r * 0.86;
      const pts = P(cx + d * Math.cos(t), cy + d * Math.sin(t), r * 0.27, t + Math.PI); // one vertex points to the centre
      outer.push(pts); poly(pts, true);
    }
    centre.forEach(([x, y], i) => { // seams from the centre patch to the two nearest corners of the outer patches
      const t = up + i * Math.PI * 2 / 5, wx = cx + r * 0.56 * Math.cos(t), wy = cy + r * 0.56 * Math.sin(t);
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(wx, wy); ctx.stroke();
      for (const pts of [outer[i], outer[(i + 4) % 5]]) {
        let best = pts[0], bd = Infinity;
        for (const p of pts) { const dd = (p[0] - wx) ** 2 + (p[1] - wy) ** 2; if (dd < bd) { bd = dd; best = p; } }
        ctx.beginPath(); ctx.moveTo(wx, wy); ctx.lineTo(best[0], best[1]); ctx.stroke();
      }
    });
    ctx.restore();
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.strokeStyle = C.ink; ctx.lineWidth = 1.6; ctx.stroke();
  }
  function symbol(id, x, y, c, C) {
    ctx.save(); ctx.strokeStyle = c; ctx.fillStyle = C.sheet; ctx.lineWidth = 1.5;
    if (id === 'iss') { // truss + four solar wings
      ctx.beginPath(); ctx.moveTo(x - 12, y); ctx.lineTo(x + 12, y); ctx.stroke();
      for (const dx of [-12, -7, 7, 12]) { ctx.fillRect(dx < 0 ? x + dx - 1.5 : x + dx - 1.5, y - 6, 3, 12); ctx.strokeRect(x + dx - 1.5, y - 6, 3, 12); }
      ctx.fillRect(x - 3, y - 2.5, 6, 5); ctx.strokeRect(x - 3, y - 2.5, 6, 5);
    } else if (id === 'geo') { // box + two panels
      ctx.fillRect(x - 4, y - 4, 8, 8); ctx.strokeRect(x - 4, y - 4, 8, 8);
      ctx.beginPath(); ctx.moveTo(x - 4, y); ctx.lineTo(x - 7, y); ctx.moveTo(x + 4, y); ctx.lineTo(x + 7, y); ctx.stroke();
      ctx.strokeRect(x - 17, y - 3.5, 10, 7); ctx.strokeRect(x + 7, y - 3.5, 10, 7);
    } else { // the Moon, at scale (never smaller than 5 px)
      const r = Math.max(5, MOON_R * st.ppm);
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
    ctx.restore();
  }

  // ---- the scene
  function draw() {
    const L = lay(); if (!L.W) return;
    const C = colours();
    ctx.clearRect(0, 0, L.W, L.H);
    // survey grid tied to the scale: one line per ruler step
    const bar = E.niceBar(st.ppm, 90), minor = bar.px / 5 >= 8 ? bar.px / 5 : bar.px / 2 >= 8 ? bar.px / 2 : 0;
    ctx.lineWidth = 1; ctx.strokeStyle = C.line;
    for (let y = L.base; y > -1; y -= bar.px) { ctx.beginPath(); ctx.moveTo(0, Math.round(y) + 0.5); ctx.lineTo(L.W, Math.round(y) + 0.5); ctx.stroke(); }
    // ball (the Earth)
    const cy = L.base + L.rpx;
    football(L.ax, cy, L.rpx, C);
    ctx.font = '500 13px "Plex Sans", system-ui, sans-serif'; ctx.fillStyle = C.ink2; ctx.textBaseline = 'middle';
    const earthTxt = 'la Terre : ballon de 22 cm', ew = ctx.measureText(earthTxt).width;
    if (L.ax - L.rpx - 14 > ew) { ctx.textAlign = 'right'; ctx.fillText(earthTxt, L.ax - L.rpx - 10, cy); }
    else if (L.W - (L.ax + L.rpx + 10) > ew + 8 && L.rpx < L.H * 0.2 && cy - 18 < L.H - 106) { ctx.textAlign = 'left'; ctx.fillText(earthTxt, L.ax + L.rpx + 10, cy - 18); }
    else if (L.rpx < L.H * 0.2) { ctx.textAlign = 'left'; ctx.fillText('la Terre :', 8, L.H - 42); ctx.fillText('ballon de 22 cm', 8, L.H - 25); }
    else { ctx.textAlign = 'left'; ctx.fillText('surface du ballon (la Terre)', 12, L.base + 22 + Math.min(L.rpx * 0.02, 20)); }
    // axis + ruler (distances above the surface)
    ctx.strokeStyle = C.line2; ctx.setLineDash([4, 4]);
    ctx.beginPath(); ctx.moveTo(L.ax + 0.5, L.base); ctx.lineTo(L.ax + 0.5, 0); ctx.stroke(); ctx.setLineDash([]);
    ctx.strokeStyle = C.ink3; ctx.fillStyle = C.ink3; ctx.font = '400 12px "Plex Mono", Consolas, monospace'; ctx.textAlign = 'left';
    if (minor) for (let y = L.base, i = 0; y > L.top - 20; y -= minor, i++) { ctx.beginPath(); ctx.moveTo(L.ax, Math.round(y) + 0.5); ctx.lineTo(L.ax + 4, Math.round(y) + 0.5); ctx.stroke(); }
    const avoid = []; // no ruler figure under the point or the true position
    if (!st.tour && st.h[st.obj] != null) avoid.push(yOf(L, st.h[st.obj]));
    if (!st.tour && st.tries[st.obj]) avoid.push(yOf(L, E.heightFromCentre(st.obj)));
    for (let k = 1, y = L.base - bar.px; y > L.top - 10; k++, y -= bar.px) {
      ctx.beginPath(); ctx.moveTo(L.ax, Math.round(y) + 0.5); ctx.lineTo(L.ax + 9, Math.round(y) + 0.5); ctx.stroke();
      if (avoid.every(v => Math.abs(y - v) > 16)) ctx.fillText(lenRuler(k * bar.m), L.ax + 22, y);
    }
    // revealed objects
    const show = st.tour ? ORDER : ORDER.filter(id => st.tries[id]);
    const gap = Math.max(26, Math.min(80, (L.W - L.ax - 190) / 2)), xr = i => L.ax + 92 + i * gap;
    show.forEach(id => {
      const y = yOf(L, E.heightFromCentre(id));
      if (y > -40) symbol(id, L.ax, y, C.ink, C);
      if (st.tour || id === st.obj) {
        const yRef = E.OBJECTS[id].ref === 'centre' ? cy : L.base;
        const i = st.tour ? ORDER.indexOf(id) : 0;
        cote(L, xr(i), yRef, y, st.tour ? [NAME[id].short, len(E.scaled(id))] : len(E.scaled(id)), C.ink, 1, C);
      } else if (y > L.top && y < L.base - 8) {
        ctx.font = '500 12px "Plex Sans", system-ui, sans-serif'; ctx.fillStyle = C.ink3; ctx.textAlign = 'right'; ctx.fillText(NAME[id].short, L.ax - 22, y);
      }
    });
    // the student's point (the bet), in laterite
    const h = st.h[st.obj];
    if (!st.tour && h != null) {
      const y = yOf(L, h), vis = Math.max(y, L.top - 8);
      ctx.strokeStyle = C.lat; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(L.ax, L.base); ctx.lineTo(L.ax, vis); ctx.stroke(); // the string
      if (y >= L.top - 8) {
        symbol(st.obj, L.ax, y, C.lat, C);
        ctx.beginPath(); ctx.arc(L.ax, y, st.obj === 'lune' ? Math.max(5, MOON_R * st.ppm) + 6 : 16, 0, Math.PI * 2); ctx.strokeStyle = C.lat; ctx.lineWidth = 2; ctx.stroke();
      } else { arrow(L.ax, L.top - 14, -1, C.lat); label(L.ax + 12, L.top - 6, 'ton essai est plus haut', C.lat, 'left', C); }
      const t = st.tries[st.obj];
      const g = E.measureOf(st.obj, h);
      if (t) {
        const yRef = E.OBJECTS[st.obj].ref === 'centre' ? cy : L.base;
        cote(L, L.ax - 40, yRef, y, ['ton essai', len(g)], C.lat, -1, C);
      } else if (y >= L.top - 8) label(L.ax - 24, y, ['ton essai', len(g)], C.lat, 'right', C, true);
      const hy = Math.min(Math.max(y, L.top - 8), L.base);
      handle.style.transform = `translate(${L.ax - 18}px, ${hy - 18}px)`;
    }
    // scale bar, bottom right of the drawing, like on a map
    const bx = L.W - 16 - bar.px, by = L.H - 76;
    if (bx > L.ax + 120) {
      ctx.strokeStyle = C.ink; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(bx, by - 5); ctx.lineTo(bx, by); ctx.lineTo(bx + bar.px, by); ctx.lineTo(bx + bar.px, by - 5); ctx.stroke();
      ctx.font = '500 12px "Plex Mono", Consolas, monospace'; ctx.fillStyle = C.ink2; ctx.textAlign = 'right'; ctx.fillText(lenRuler(bar.m) + ' sur le ballon', L.W - 16, by - 14);
    }
  }

  // ---- panel
  const out = $('[data-guess-out]'), res = $('[data-result]'), big = $('[data-result-big]'), txt = $('[data-result-text]');
  const near = $('[data-near]'), next = $('[data-next]'), how = $('[data-how]');
  function syncPanel() {
    const id = st.obj, h = st.h[id];
    if (h != null) {
      const g = E.measureOf(id, h);
      out.textContent = len(g) + (id === 'lune' ? ' du centre' : ' au-dessus');
      handle.setAttribute('aria-valuenow', String(Math.round(g * 10000) / 10));
      handle.setAttribute('aria-valuetext', len(g) + (id === 'lune' ? ' du centre du ballon' : ' au-dessus du ballon'));
    }
    const t = st.tries[id];
    res.hidden = !t; near.hidden = !t || E.scaled(id) / Math.max(E.scaled(id), t.g) > 0.12;
    if (t) {
      const r = t.r, n = r.ratio > 1 ? r.ratio : 1 / r.ratio, nTxt = num(n, n < 10 ? 1 : 0);
      big.textContent = len(r.truth);
      res.dataset.state = r.ok ? 'ok' : 'ko';
      const where = id === 'lune' ? 'du centre du ballon' : 'au-dessus du ballon';
      const verdict = r.ok ? 'Réussi, à moins de 30 % près !' : `Ton essai est ${nTxt} fois trop ${r.ratio > 1 ? 'loin' : 'près'}. Tire à nouveau le point.`;
      txt.textContent = fr(`Vraie distance ${NAME[id].of} ${where}. Ton essai : ${len(t.g)}, soit ${km(E.toReal(t.g))} en vrai. ${verdict}`);
    }
    const nextId = ORDER.find(k => k !== id && !ch.isDone(k));
    next.hidden = !(t && t.r.ok && nextId);
    next.dataset.to = nextId || '';
    renderTable();
    if (ctlE) ctlE.refresh();
  }
  function renderTable() {
    $('[data-table]').innerHTML = ORDER.map(id => {
      const t = st.tries[id], o = E.OBJECTS[id];
      const ball = t || st.tour ? len(E.scaled(id)) : '?';
      const guess = t ? `<span class="${t.r.ok ? 'is-ok' : 'is-ko'}">${len(t.g)}</span>` : '—';
      return `<tr${id === st.obj ? ' class="cur"' : ''}><th scope="row">${id === 'geo' ? 'Géostat.' : NAME[id].short}</th><td>${km(o.km)}${o.ref === 'centre' ? '<small>centre à centre</small>' : '<small>d\'altitude</small>'}</td><td>${ball}</td><td>${guess}</td></tr>`;
    }).join('');
  }
  function validate() {
    const id = st.obj, h = st.h[id]; if (h == null || st.tour) return;
    const g = E.measureOf(id, h), r = E.check(id, g);
    st.tries[id] = { g, r };
    const top = Math.max(E.heightFromCentre(id) + (id === 'lune' ? MOON_R : 0), h) - E.BALL_R;
    setZoom(fitTo(top, 0.8), true);
    if (r.ok) ch.complete(id);
    syncPanel(); dirty();
  }
  function newTry() { if (st.tries[st.obj]) { delete st.tries[st.obj]; syncPanel(); } }
  function setH(h) {
    const a = Math.min(MAX_A, Math.max(MIN_A, h - E.BALL_R));
    st.h[st.obj] = E.BALL_R + a; syncPanel(); dirty();
  }
  function keepVisible() {
    const L = lay(), y = yOf(L, st.h[st.obj]), a = st.h[st.obj] - E.BALL_R;
    if (y < L.top + 24) setZoom(fitTo(a, 0.7), true);
    else if (L.base - y < 14 && st.target < st.b.max) setZoom(fitTo(a, 0.45), true);
  }

  // object choice
  const pick = S.seg($('[data-obj]'), v => {
    st.obj = v;
    handle.setAttribute('aria-label', NAME[v].label);
    how.textContent = fr(`Tire le point de ton essai vers le haut depuis le ballon, puis lâche. Au clavier : flèches haut et bas, puis Entrée.${v === 'lune' ? ' Pour la Lune, la distance se compte depuis le centre du ballon.' : ''}`);
    if (st.h[v] == null && st.ppm) { const L = lay(); st.h[v] = E.BALL_R + (L.hd * 0.3) / st.ppm; }
    const t = st.tries[v];
    if (t) setZoom(fitTo(Math.max(E.heightFromCentre(v), st.h[v]) - E.BALL_R, 0.8), true);
    syncPanel(); dirty();
  });
  next.addEventListener('click', () => { if (next.dataset.to) { pick.set(next.dataset.to); handle.focus(); } });
  $('[data-validate]').addEventListener('click', validate);
  ctlE = S.mount({
    primary: { run: validate, label: 'Valider ma position' },
    reset() { st.tries = {}; syncPanel(); dirty(); },
    step(dir) { if (st.h[st.obj] == null) return; const a = st.h[st.obj] - E.BALL_R; newTry(); setH(E.BALL_R + (dir > 0 ? Math.max(a * 1.06, a + MIN_A) : Math.min(a / 1.06, a - MIN_A))); keepVisible(); },
    status: () => { const h = st.h[st.obj]; return [`objet : ${NAME[st.obj].short}`, h != null ? `ton essai : ${len(E.measureOf(st.obj, h))}` : '', `1 cm = ${K.cmkm} km`]; },
  });
  near.addEventListener('click', () => setZoom(fitTo(E.scaled(st.obj) + (st.obj === 'lune' ? MOON_R - E.BALL_R : 0), 0.6), true));

  // zoom controls
  const zr = $('#ech-z');
  zr.addEventListener('input', () => setZoom(E.ppmFromSlider(+zr.value / 1000, st.b.min, st.b.max), false));
  $('[data-zoom-in]').addEventListener('click', () => setZoom(st.target * 1.6, true));
  $('[data-zoom-out]').addEventListener('click', () => setZoom(st.target / 1.6, true));
  $('[data-fit]').addEventListener('click', () => {
    const tops = [st.h[st.obj] || 0, ...ORDER.filter(id => st.tries[id] || st.tour).map(E.heightFromCentre)];
    setZoom(fitTo(Math.max(...tops) - E.BALL_R + (st.tries.lune || st.tour ? MOON_R : 0), 0.85), true);
  });
  function syncZoomUI() {
    const L = lay();
    zr.value = String(Math.round(E.sliderFromPpm(st.ppm, st.b.min, st.b.max) * 1000));
    zr.style.setProperty('--p', (zr.value / 10) + '%');
    zr.setAttribute('aria-valuetext', `Hauteur visible : ${len(L.hd / st.ppm)}`);
  }

  // true-scale tour: every object shown, continuous zoom from the ISS to the Moon
  const tourBox = $('[data-true-scale]');
  tourBox.addEventListener('change', () => {
    st.tour = tourBox.checked; handle.hidden = st.tour;
    if (st.tour) { st.tourT = reduce ? 1 : 0; st.ppm = st.target = reduce ? st.b.min : st.b.max; }
    else setZoom(fitTo(Math.max(st.h[st.obj] || 0.3, E.BALL_R + 0.01) - E.BALL_R, 0.8), true);
    syncPanel(); dirty();
  });

  // pointer: drag the point; two fingers pinch the zoom; wheel zooms
  const ptrs = new Map();
  let drag = null, pinch = null;
  const posY = e => e.clientY - cv.getBoundingClientRect().top;
  const posX = e => e.clientX - cv.getBoundingClientRect().left;
  cv.addEventListener('pointerdown', e => {
    cv.setPointerCapture(e.pointerId);
    ptrs.set(e.pointerId, { x: posX(e), y: posY(e) });
    if (ptrs.size === 2) {
      const [a, b] = [...ptrs.values()];
      pinch = { d0: Math.hypot(a.x - b.x, a.y - b.y) || 1, p0: st.ppm }; drag = null; return;
    }
    if (st.tour) return;
    e.preventDefault();
    drag = { id: e.pointerId, y: posY(e) };
    newTry(); setH(hOf(lay(), drag.y));
    handle.focus({ preventScroll: true });
  });
  cv.addEventListener('pointermove', e => {
    if (!ptrs.has(e.pointerId)) return;
    ptrs.set(e.pointerId, { x: posX(e), y: posY(e) });
    if (pinch && ptrs.size >= 2) {
      const [a, b] = [...ptrs.values()];
      setZoom(pinch.p0 * Math.hypot(a.x - b.x, a.y - b.y) / pinch.d0, false); return;
    }
    if (drag && drag.id === e.pointerId) { drag.y = posY(e); setH(hOf(lay(), drag.y)); }
  });
  const up = e => {
    ptrs.delete(e.pointerId);
    if (ptrs.size < 2) pinch = null;
    if (drag && drag.id === e.pointerId) { drag = null; validate(); }
  };
  cv.addEventListener('pointerup', up);
  cv.addEventListener('pointercancel', e => { ptrs.delete(e.pointerId); pinch = null; drag = null; });
  cv.addEventListener('wheel', e => { e.preventDefault(); setZoom(st.target * Math.exp(-e.deltaY * 0.0015), false); }, { passive: false });

  // keyboard on the point (role="slider")
  handle.addEventListener('keydown', e => {
    const a = st.h[st.obj] - E.BALL_R, f = e.shiftKey ? 1.3 : 1.06;
    let na = null;
    switch (e.key) {
      case 'ArrowUp': case 'ArrowRight': na = Math.max(a * f, a + MIN_A); break;
      case 'ArrowDown': case 'ArrowLeft': na = Math.min(a / f, a - MIN_A); break;
      case 'PageUp': na = a * 1.5; break;
      case 'PageDown': na = a / 1.5; break;
      case 'Home': na = MIN_A; break;
      case 'End': na = MAX_A; break;
      case 'Enter': case ' ': e.preventDefault(); validate(); return;
      case '+': case '=': e.preventDefault(); setZoom(st.target * 1.6, true); return;
      case '-': case '_': e.preventDefault(); setZoom(st.target / 1.6, true); return;
      default: return;
    }
    e.preventDefault(); newTry(); setH(E.BALL_R + na); keepVisible();
  });

  // ---- animation loop: draws only when something changed
  let last = 0;
  function tick(now) {
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 0; last = now;
    let anim = false;
    if (st.tour && st.tourT < 1) {
      st.tourT = Math.min(1, st.tourT + dt / 8);
      const u = st.tourT < 0.5 ? 2 * st.tourT * st.tourT : 1 - (-2 * st.tourT + 2) ** 2 / 2;
      st.ppm = st.target = E.ppmFromSlider(1 - u, st.b.min, st.b.max); anim = true;
    } else if (st.target && Math.abs(Math.log(st.target / st.ppm)) > 1e-3) {
      st.ppm = Math.exp(Math.log(st.ppm) + (Math.log(st.target) - Math.log(st.ppm)) * 0.16); anim = true;
    } else if (st.target) st.ppm = st.target;
    if (drag) { // pulling near the top edge zooms out continuously, so the point can go as far as the Moon
      const L = lay();
      if (drag.y < L.top + 40 && st.ppm > st.b.min) { const k = Math.min(1, (L.top + 40 - drag.y) / 40); st.ppm = st.target = Math.max(st.b.min, st.ppm * (1 - 0.02 - 0.05 * k)); anim = true; }
      if (anim) setH(hOf(lay(), drag.y));
    }
    if (anim || need) { need = false; draw(); syncZoomUI(); }
    requestAnimationFrame(tick);
  }
  new MutationObserver(dirty).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'class'] });

  // ---- start
  recompute();
  const q = S.params().values.obj;
  pick.set(ORDER.includes(q) ? q : (ORDER.find(id => !ch.isDone(id)) || 'iss'));
  syncPanel();
  requestAnimationFrame(tick);
  window.GLEchellesTest = { st, place(id, m) { pick.set(id); setH(E.OBJECTS[id].ref === 'centre' ? m : E.BALL_R + m); validate(); }, tour(on) { tourBox.checked = on; tourBox.dispatchEvent(new Event('change')); } };
})();
// ?demo=iss|geo|lune|tour : scripted states for screenshots
(function () {
  const m = /[?&]demo=(\w+)/.exec(location.search); if (!m) return;
  const t = window.GLEchellesTest;
  setTimeout(() => {
    if (m[1] === 'iss') t.place('iss', 0.3);
    if (m[1] === 'geo') t.place('geo', 0.55);
    if (m[1] === 'lune') t.place('lune', 3);
    if (m[1] === 'tour') t.tour(true);
  }, 200);
})();
