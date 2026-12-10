/* SenSpaceLab — diagrams of the university lessons D1 D5 D7 D8 (lot cours-d1), on the GLDiagram API of
 * js/ui/diagram/core.js: register(name, factory(ctx, params) -> { state, set, reveal }).
 * Every number comes from a tested engine (GLTle, GLDoppler, GLBattery, GLImaging, GLPhysics, GLMission) and carries the
 * mark C; real data (GL_TLES, GL_BEACONS) carry their source.
 *   tleInspector  D1 : a real TLE of GaindéSat-1A, field by field (choose a field, or touch it in the two lines)
 *   orbitElements D1 : the six elements drawn in perspective; one element at a time on the slider
 *   tleAge        D1 : SGP4 position of an old TLE against the next published ones (error against age, real data)
 *   dopplerPass   D5 : a pass, the received frequency sliding, and a receiver you tune to follow it
 *   batteryOrbits D7 : state of charge orbit after orbit, battery size on the slider
 *   beaconVolts   D7 : the 277 battery voltages of GaindéSat-1A (SatNOGS), sunlit and in the shadow
 *   swathSweep    D8 : the swaths of a camera falling on the groundnut basin, orbit after orbit, until it is covered
 * Needs GLDiagram and the engines above. Classic script, file:// friendly. */
(function (root) {
  'use strict';
  const D = root.GLDiagram;
  if (!D) return;
  const P = root.GLPhysics, M = root.GLMission;
  const clear = g => { while (g.firstChild) g.firstChild.remove(); };
  const T = (g, x, y, text, cls = 'dg-caption', anchor = 'start') => D.h('text', { x, y, class: cls, 'text-anchor': anchor }, g, text);
  const MOIS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
  const dfmt = t => { const d = new Date(t); return d.getUTCDate() + ' ' + MOIS[d.getUTCMonth()] + ' ' + d.getUTCFullYear(); };
  const DAY = 86400000;

  /* ================================================================== tleInspector (D1) */
  const TLE_PICK = [['epoch', 'Époque'], ['n', 'n'], ['incl', 'i'], ['raan', 'Ω'], ['ecc', 'e'], ['argp', 'ω'], ['ma', 'M'], ['bstar', 'B*'], ['check2', 'Contrôle']];
  D.register('tleInspector', (ctx, p) => {
    const L = root.GLTle, TL = root.GL_TLES || [];
    let i = Math.min(TL.length - 1, p.i || 0), key = p.field || 'n';
    const box = D.h('div', { class: 'dgd-tle', role: 'img', 'aria-label': 'Les deux lignes d’un TLE réel de GaindéSat-1A, publié par CelesTrak.', style: 'background:var(--surface);border:1px solid var(--line);border-radius:var(--r);padding:14px 16px;display:grid;gap:8px;font-family:var(--f-mono);font-size:clamp(12px,1.35vw,16px);line-height:1.6;color:var(--ink-2)' }, ctx.figure);
    const head = D.h('div', { style: 'font-family:var(--f-sans);font-size:13px;color:var(--ink-3)' }, box);
    const lines = [D.h('div', { style: 'display:flex;flex-wrap:wrap;row-gap:2px' }, box), D.h('div', { style: 'display:flex;flex-wrap:wrap;row-gap:2px' }, box)];
    const sl = D.slider(ctx.controls, { label: 'TLE publié', min: 1, max: TL.length, step: 1, value: i + 1, format: v => `n° ${v} · ${dfmt(Date.parse(TL[v - 1].epoch))}` });
    sl.on(v => { i = v - 1; draw(); });
    const ch = D.choice(ctx.controls, 'Champ', TLE_PICK, key, v => { key = v; draw(); });
    function state() { const t = TL[i]; return Object.assign({ i, key, epochIso: t.epoch }, L.parse(t.l1, t.l2)); }
    function draw() {
      const t = TL[i], s = state();
      head.textContent = 'GaindéSat-1A · NORAD ' + s.norad + ' · CelesTrak';
      [t.l1, t.l2].forEach((txt, k) => {
        clear(lines[k]);
        let col = 0;
        while (col < txt.length) {
          const f = L.fieldAt(k + 1, col);
          const end = f ? f.end : col + 1;
          const on = f && f.key === key;
          const sp = D.h('span', { style: `white-space:pre;padding:0 1px;border-radius:3px;${f ? 'cursor:pointer;' : ''}${on ? 'background:var(--mine-tint);color:var(--mine);font-weight:500;outline:1px solid var(--mine)' : f ? 'color:var(--ink)' : ''}`, title: f ? f.label : null }, lines[k], txt.slice(col, end));
          if (f && TLE_PICK.some(x => x[0] === f.key)) sp.addEventListener('click', () => { key = f.key; ch.set(key); draw(); });
          col = end;
        }
      });
      const f = L.FIELDS.find(x => x.key === key);
      const raw = (f.line === 1 ? t.l1 : t.l2).slice(f.start, f.end).trim();
      const v = (x, dg, u, extra) => D.val(x, dg, u, 'GLTle.parse', ['GL_TLES[' + i + ']'], Object.assign({ src: 'celestrak' }, extra || {}));
      let val = '';
      if (key === 'epoch') val = `${dfmt(s.epoch)}, ${new Date(s.epoch).toISOString().slice(11, 16)} UTC`;
      else if (key === 'n') val = `${v(s.n, 5, 'tours par jour')} → altitude moyenne ${D.val(s.hMean, 0, 'km', 'GLTle.meanAltitude', [s.n])}, un tour en ${D.val(s.periodMin, 1, 'min', 'GLTle.parse', ['GL_TLES[' + i + ']'])}`;
      else if (key === 'ecc') val = `${v(s.ecc, 7, '')} → périgée ${D.val(s.hPerigee, 0, 'km', 'GLTle.parse', ['GL_TLES[' + i + ']'])}, apogée ${D.val(s.hApogee, 0, 'km', 'GLTle.parse', ['GL_TLES[' + i + ']'])}`;
      else if (key === 'bstar') val = v(s.bstar, 7, 'par rayon terrestre');
      else if (key === 'check2') val = `écrite ${raw}, recalculée ${D.val(L.checksum(t.l2), 0, '', 'GLTle.checksum', ['ligne 2'])} : ${L.checksumOk(t.l2) ? 'la ligne est intacte' : 'la ligne est abîmée'}`;
      else val = v(s[key], 4, '°');
      ctx.readoutHtml(`<span><b>${D.esc(f.label)}</b></span><span>Colonnes ${f.start + 1} à ${f.end} de la ligne ${f.line} : « ${D.esc(raw)} »</span><span>${val}</span>`);
      ctx.emit(s);
    }
    draw();
    return { state, set(q) { if (q.i != null) { i = q.i; sl.set(i + 1, true); } if (q.field) { key = q.field; ch.set(key); } draw(); },
      reveal() { const order = TLE_PICK.map(x => x[0]); let k = 0; return new Promise(res => { const step = () => { key = order[k]; ch.set(key); draw(); if (++k < order.length && !D.reduced()) setTimeout(step, 450); else res(); }; step(); }); } };
  });

  /* ================================================================== orbitElements (D1) */
  const EL = [['h', 'Altitude'], ['e', 'e'], ['inc', 'i'], ['raan', 'Ω'], ['argp', 'ω'], ['ma', 'M']];
  const EL_RANGE = { h: { min: 200, max: 20000, step: 10, unit: 'km', log: true, digits: 0, label: 'Altitude moyenne (demi-grand axe − rayon terrestre)' },
    e: { min: 0, max: 0.6, step: 0.001, unit: '', digits: 3, label: 'Excentricité e' }, inc: { min: 0, max: 180, step: 0.1, unit: '°', digits: 1, label: 'Inclinaison i' },
    raan: { min: 0, max: 360, step: 1, unit: '°', digits: 0, label: 'Nœud ascendant Ω' }, argp: { min: 0, max: 360, step: 1, unit: '°', digits: 0, label: 'Argument du périgée ω' },
    ma: { min: 0, max: 360, step: 1, unit: '°', digits: 0, label: 'Anomalie moyenne M' } };
  D.register('orbitElements', (ctx, p) => {
    const L = root.GLTle, RE = L.RE;
    const t0 = (root.GL_TLES || [])[p.i || 0];
    const e0 = t0 ? L.parse(t0.l1, t0.l2) : { hMean: 500, ecc: 0, incl: 97.4, raan: 0, argp: 0, ma: 0 };
    const v = { h: p.h || Math.round(e0.hMean), e: p.e != null ? p.e : +e0.ecc.toFixed(3), inc: p.inc != null ? p.inc : Math.round(e0.incl * 10) / 10, raan: Math.round(e0.raan), argp: Math.round(e0.argp), ma: Math.round(e0.ma) };
    let key = p.field || 'inc', sl = null;
    const W = 760, H = 400, CX = 380, CY = 205;
    const svg = ctx.svgBox(W, H, 'La Terre, le plan de l’équateur et l’orbite décrite par les six éléments, vus en perspective.');
    const g = D.h('g', {}, svg);
    const wrap = D.h('div', { style: 'display:contents' }, ctx.controls);
    D.choice(ctx.controls, 'Élément', EL, key, k => { key = k; mkSlider(); draw(); });
    function mkSlider() {
      clear(wrap);
      const r = EL_RANGE[key];
      sl = D.slider(wrap, { label: r.label, min: r.min, max: r.max, step: r.step, value: v[key], unit: r.unit === '°' ? '' : r.unit, digits: r.digits, log: r.log, format: r.unit === '°' ? x => D.fmt(x, r.digits) + '°' : undefined });
      sl.on(x => { v[key] = x; draw(); });
    }
    const AZ = -35 * Math.PI / 180, ELV = 24 * Math.PI / 180;
    function proj(q, k) {
      const x1 = q.x * Math.cos(AZ) - q.y * Math.sin(AZ), y1 = q.x * Math.sin(AZ) + q.y * Math.cos(AZ);
      return { X: CX + k * x1, Y: CY - k * (y1 * Math.sin(ELV) + q.z * Math.cos(ELV)), depth: -y1 * Math.cos(ELV) + q.z * Math.sin(ELV) };
    }
    function state() {
      const a = RE + v.h, n = P.revsPerDay(v.h);
      return Object.assign({}, v, { aKm: a, n, periodMin: P.period(v.h) / 60, hPerigee: a * (1 - v.e) - RE, hApogee: a * (1 + v.e) - RE });
    }
    function draw() {
      const s = state(); clear(g);
      const k = 165 / (s.aKm * (1 + s.e)), ER = Math.min(RE * k, 92);   // Earth drawn smaller than to scale in low orbit, said on the drawing
      const el = { aKm: s.aKm, e: s.e, incDeg: s.inc, raanDeg: s.raan, argpDeg: s.argp };
      // equator plane (ellipse in perspective) and the vernal direction
      const eq = []; for (let u = 0; u <= 360; u += 6) eq.push(proj({ x: Math.cos(u * D.D2R) * s.aKm * 1.25, y: Math.sin(u * D.D2R) * s.aKm * 1.25, z: 0 }, k));
      D.h('polyline', { points: eq.map(q => D.pt(q.X, q.Y)).join(' '), class: 'dg-dash' }, g);
      const ar = proj({ x: s.aKm * 1.4, y: 0, z: 0 }, k), o = proj({ x: 0, y: 0, z: 0 }, k);
      D.h('line', { x1: o.X, y1: o.Y, x2: ar.X, y2: ar.Y, class: 'dg-thin' }, g);
      T(g, ar.X + 6, ar.Y + 4, 'point vernal', 'dg-caption');
      if (ER < RE * k - 1) T(g, 16, H - 12, 'Terre dessinée plus petite qu’à l’échelle, pour voir l’orbite.', 'dg-caption');
      // orbit: back half (behind the Earth) dashed
      const pts = []; for (let m = 0; m <= 360; m += 2) pts.push(proj(L.elementsToEci(Object.assign({ maDeg: m }, el)), k));
      const hidden = q => q.depth < 0 && Math.hypot(q.X - CX, q.Y - CY) < ER;
      D.h('polyline', { points: pts.filter(q => !hidden(q)).length ? pts.map(q => D.pt(q.X, q.Y)).join(' ') : '', class: 'dg-orbit', style: 'stroke-dasharray:4 4;opacity:0.6' }, g);
      D.h('circle', { cx: CX, cy: CY, r: ER, class: 'dg-earth' }, g);
      T(g, CX, CY + ER - 12, 'Terre', 'dg-caption', 'middle');
      let seg = [];
      const flush = () => { if (seg.length > 1) D.h('polyline', { points: seg.map(q => D.pt(q.X, q.Y)).join(' '), class: 'dg-orbit', style: 'stroke-width:2.5' }, g); seg = []; };
      pts.forEach(q => { if (hidden(q)) flush(); else seg.push(q); }); flush();
      // line of nodes, perigee, satellite
      const node = proj(L.elementsToEci(Object.assign({}, el, { aKm: s.aKm * 1.3, maDeg: 0, argpDeg: 0, e: 0 })), k);
      D.h('line', { x1: CX, y1: CY, x2: node.X, y2: node.Y, class: 'dg-ink' }, g);
      T(g, node.X + 6, node.Y + 16, 'nœud ascendant', 'dg-label');
      if (s.e > 0.002) { const pe = proj(L.elementsToEci(Object.assign({ maDeg: 0 }, el)), k); D.h('circle', { cx: pe.X, cy: pe.Y, r: 5, class: 'dg-ink-fill' }, g); T(g, pe.X + 8, pe.Y + 14, 'périgée', 'dg-caption'); }
      const sat = proj(L.elementsToEci(Object.assign({ maDeg: s.ma }, el)), k);
      const so = D.h('g', { class: 'dg-obj is-current' }, g);
      D.h('circle', { cx: sat.X, cy: sat.Y, r: 8, class: 'dg-handle', style: hidden(sat) ? 'opacity:0.45' : '' }, so);
      T(so, sat.X - 12, sat.Y - 10, 'satellite', 'dg-label', 'end');
      ctx.readoutHtml(`<span>Mouvement moyen : ${D.val(s.n, 3, 'tours par jour', 'GLPhysics.revsPerDay', [s.h])} ; un tour en ${D.val(s.periodMin, 1, 'min', 'GLPhysics.period', [s.h])}</span><span>Périgée ${D.val(s.hPerigee, 0, 'km', 'GLTle.elementsToEci', [{ aKm: Math.round(s.aKm), e: s.e }])} · apogée ${D.val(s.hApogee, 0, 'km', 'GLTle.elementsToEci', [{ aKm: Math.round(s.aKm), e: s.e }])}</span><span>Deux corps seulement : ni J2, ni traînée. C’est ce que SGP4 ajoute.</span>`);
      ctx.emit(s);
    }
    mkSlider(); draw();
    return { state, set(q) { Object.keys(q).forEach(x => { if (x in v) v[x] = q[x]; }); mkSlider(); draw(); },
      reveal() { const m0 = v.ma; return D.tween(0, 360, 2600, x => { v.ma = (m0 + x) % 360; if (key === 'ma' && sl) sl.set(v.ma, true); draw(); }, u => u); } };
  });

  /* ================================================================== tleAge (D1) */
  D.register('tleAge', (ctx, p) => {
    const L = root.GLTle, TL = root.GL_TLES || [];
    const at = iso => { const t = Date.parse(iso); let b = 0; TL.forEach((x, k) => { if (Math.abs(Date.parse(x.epoch) - t) < Math.abs(Date.parse(TL[b].epoch) - t)) b = k; }); return b; };
    const STARTS = [[0, 'Août 2024'], [at('2025-06-01'), 'Juin 2025'], [at('2025-11-15'), 'Nov. 2025']];
    let i0 = STARTS[0][0], age = p.age != null ? p.age : 7;
    const maxAge = p.maxAge || 45, sat = root.satellite;
    const W = 760, H = 340, X0 = 80, X1 = 720, Y0 = 24, Y1 = 280;
    const svg = ctx.svgBox(W, H, 'Écart entre la position prédite par un vieux TLE et celle du TLE publié plus tard, en fonction de l’âge du TLE.');
    const g = D.h('g', {}, svg);
    const ch = D.choice(ctx.controls, 'TLE de départ', STARTS.map(([k, l]) => [k, l]), i0, k => { i0 = k; series = build(); draw(); });
    const sl = D.slider(ctx.controls, { label: 'Âge du TLE', min: 0, max: maxAge, step: 0.5, value: age, digits: 1, unit: 'jours' });
    sl.on(x => { age = x; draw(); });
    const yMin = 0.1, yMax = 30000;
    const X = d => X0 + d / maxAge * (X1 - X0), Y = e => Y1 - (Math.log10(Math.max(yMin, e)) - Math.log10(yMin)) / (Math.log10(yMax) - Math.log10(yMin)) * (Y1 - Y0);
    function build() {
      const out = [], e0 = Date.parse(TL[i0].epoch);
      for (let j = i0 + 1; j < TL.length; j++) {
        const d = (Date.parse(TL[j].epoch) - e0) / DAY; if (d > maxAge) break; if (d < 0.2) continue;
        const err = sat ? L.propagationErrorKm(TL, i0, d, sat) : NaN;
        if (isFinite(err)) out.push({ d, err, j });
      }
      return out;
    }
    let series = build();
    function state() {
      const near = series.reduce((a, b) => (!a || Math.abs(b.d - age) < Math.abs(a.d - age) ? b : a), null);
      return { i: i0, age, near, errKm: near ? near.err : NaN, n: series.length, ok: !!sat };
    }
    function draw() {
      const s = state(); clear(g);
      D.h('line', { x1: X0, y1: Y1, x2: X1, y2: Y1, class: 'dg-ink' }, g);
      D.h('line', { x1: X0, y1: Y0, x2: X0, y2: Y1, class: 'dg-ink' }, g);
      [[1, '1 km'], [10, '10 km'], [100, '100 km'], [1000, '1 000 km'], [10000, '10 000 km']].forEach(([e, l]) => { D.h('line', { x1: X0, y1: Y(e), x2: X1, y2: Y(e), class: 'dg-grid' }, g); T(g, X0 - 8, Y(e) + 4, l, 'dg-label-mono', 'end'); });
      for (let d = 0; d <= maxAge; d += 7) T(g, X(d), Y1 + 18, d + ' j', 'dg-label-mono', 'middle');
      T(g, X1, Y1 + 38, 'âge du TLE au moment de la prédiction', 'dg-caption', 'end');
      if (!s.ok) T(g, (X0 + X1) / 2, (Y0 + Y1) / 2, 'satellite.js n’est pas chargé : pas de calcul SGP4', 'dg-label', 'middle');
      if (series.length) D.h('polyline', { points: series.map(q => D.pt(X(q.d), Y(q.err))).join(' '), class: 'dg-curve' }, g);
      series.forEach(q => D.h('circle', { cx: X(q.d), cy: Y(q.err), r: 3, class: 'dg-ink-fill' }, g));
      const mk = D.h('g', { class: 'dg-obj is-current' }, g);
      D.h('line', { x1: X(age), y1: Y0, x2: X(age), y2: Y1, class: 'dg-mine-line' }, mk);
      if (s.near) D.h('circle', { cx: X(s.near.d), cy: Y(s.near.err), r: 7, class: 'dg-handle' }, mk);
      D.drag(svg, mk, q => { age = Math.max(0, Math.min(maxAge, Math.round((q.x - X0) / (X1 - X0) * maxAge * 2) / 2)); sl.set(age, true); draw(); });
      ctx.readoutHtml(s.near
        ? `<span>TLE du ${dfmt(Date.parse(TL[i0].epoch))}, propagé par SGP4 sur ${D.val(s.near.d, 1, 'jours', 'GLTle.epochGapDays', ['GL_TLES', i0, s.near.j])} :</span><span>écart avec le TLE publié ce jour-là : ${D.val(s.errKm, s.errKm < 10 ? 1 : 0, 'km', 'GLTle.propagationErrorKm', ['GL_TLES', i0, Math.round(s.near.d * 10) / 10], { src: 'celestrak', note: 'SGP4 de satellite.js ; le TLE suivant sert de référence, ce n’est pas la vraie position' })}</span>`
        : '<span>Aucun TLE publié dans cet intervalle.</span>');
      ctx.emit(s);
    }
    draw();
    return { state, set(q) { if (q.age != null) { age = q.age; sl.set(age, true); } draw(); },
      reveal() { return D.tween(0, Math.min(30, maxAge), 2200, x => { age = Math.round(x * 2) / 2; sl.set(age, true); draw(); }, u => u); } };
  });

  /* ================================================================== dopplerPass (D5) */
  D.register('dopplerPass', (ctx, p) => {
    const G = root.GLDoppler;
    const h = p.h || 500, f = p.f || (P.LINK ? P.LINK.f : 401.8), bw = p.bw || 5000, minEl = p.minEl || 0;
    let maxEl = p.maxEl || 90, tune = p.tune != null ? p.tune : 0, u = 0.15, track = !!p.track;
    const W = 760, H = 400;
    const svg = ctx.svgBox(W, H, 'À gauche, le satellite traverse le ciel de la station ; à droite, le décalage de fréquence reçu au fil du passage et la bande du récepteur.');
    const g = D.h('g', {}, svg);
    const st = D.slider(ctx.controls, { label: 'Moment du passage', min: 0, max: 100, step: 0.5, value: u * 100, digits: 0, format: v => D.fmt(v, 0) + ' %' });
    st.on(v => { u = v / 100; draw(); });
    const sf = D.slider(ctx.controls, { label: 'Réglage du récepteur', min: -12, max: 12, step: 0.1, value: tune / 1000, digits: 1, unit: 'kHz' });
    sf.on(v => { tune = v * 1000; track = false; draw(); });
    const ce = D.choice(ctx.controls, 'Hauteur maximale', [[90, '90°'], [45, '45°'], [20, '20°']], maxEl, v => { maxEl = v; draw(); });
    function state() {
      const c = G.curve(h, f, maxEl, minEl, 181), sm = G.summary(h, f, maxEl, minEl);
      const k = Math.round(u * (c.length - 1)), now = c[k];
      if (track) tune = now.shiftHz;
      return { h, f, maxEl, bw, u, tune, curve: c, sum: sm, now, inBand: Math.abs(now.shiftHz - tune) <= bw / 2, fraction: track ? 1 : G.fractionInBand(h, f, maxEl, minEl, tune, bw) };
    }
    // sky (left) and plot (right)
    const SX = 170, SY = 330, SR = 140, PX0 = 360, PX1 = 730, PY0 = 30, PY1 = 330, FMAX = 12000;
    const Yf = hz => (PY0 + PY1) / 2 - hz / FMAX * (PY1 - PY0) / 2;
    function draw() {
      const s = state(); clear(g);
      // sky dome: elevation drawn as height, west on the left, east on the right (schematic, not an azimuth map)
      D.h('line', { x1: SX - SR - 10, y1: SY, x2: SX + SR + 10, y2: SY, class: 'dg-ground-line' }, g);
      D.h('line', { x1: SX - SR, y1: SY - SR, x2: SX + SR, y2: SY - SR, class: 'dg-grid' }, g); T(g, SX - SR - 6, SY - SR + 4, '90°', 'dg-label-mono', 'end');
      D.h('rect', { x: SX - 7, y: SY - 12, width: 14, height: 12, class: 'dg-ink-box-fill' }, g);
      T(g, SX, SY + 20, 'station', 'dg-caption', 'middle');
      T(g, SX - SR, SY + 20, 'lever', 'dg-caption', 'middle'); T(g, SX + SR, SY + 20, 'coucher', 'dg-caption', 'middle');
      const sky = q => ({ x: SX + SR * (q.t / s.sum.durationS * 2 - 1), y: SY - SR * Math.sin(Math.max(0, q.el) * D.D2R) });   // time across, height up
      D.h('polyline', { points: s.curve.map(q => { const z = sky(q); return D.pt(z.x, z.y); }).join(' '), class: 'dg-orbit' }, g);
      const z = sky(s.now);
      const so = D.h('g', { class: 'dg-obj is-current' }, g);
      D.h('line', { x1: SX, y1: SY - 12, x2: z.x, y2: z.y, class: 'dg-thin' }, so);
      D.h('circle', { cx: z.x, cy: z.y, r: 8, class: 'dg-handle' }, so);
      T(g, 20, 26, 'Hauteur dans le ciel de la station', 'dg-caption');
      // plot of the shift
      D.h('line', { x1: PX0, y1: PY0, x2: PX0, y2: PY1, class: 'dg-ink' }, g);
      D.h('line', { x1: PX0, y1: Yf(0), x2: PX1, y2: Yf(0), class: 'dg-thin' }, g);
      [-10, -5, 5, 10].forEach(kh => { D.h('line', { x1: PX0, y1: Yf(kh * 1000), x2: PX1, y2: Yf(kh * 1000), class: 'dg-grid' }, g); T(g, PX0 - 6, Yf(kh * 1000) + 4, (kh > 0 ? '+' : '−') + Math.abs(kh) + ' kHz', 'dg-label-mono', 'end'); });
      T(g, PX0 - 6, Yf(0) + 4, '0', 'dg-label-mono', 'end');
      const Xt = t => PX0 + t / s.sum.durationS * (PX1 - PX0);
      const top = Yf(s.tune + bw / 2), bot = Yf(s.tune - bw / 2);
      D.h('rect', { x: PX0, y: Math.max(PY0, top), width: PX1 - PX0, height: Math.max(0, Math.min(PY1, bot) - Math.max(PY0, top)), style: 'fill:var(--accent-tint);stroke:var(--accent);stroke-width:1' }, g);
      T(g, PX1 - 4, Math.min(PY1 - 4, Math.max(PY0, top) + 14), 'bande du récepteur', 'dg-label', 'end');
      D.h('polyline', { points: s.curve.map(q => D.pt(Xt(q.t), Yf(q.shiftHz))).join(' '), class: 'dg-curve', style: 'stroke:var(--ink)' }, g);
      const mk = D.h('g', { class: 'dg-obj is-current' }, g);
      D.h('line', { x1: Xt(s.now.t), y1: PY0, x2: Xt(s.now.t), y2: PY1, class: 'dg-mine-line' }, mk);
      D.h('circle', { cx: Xt(s.now.t), cy: Yf(s.now.shiftHz), r: 7, class: 'dg-handle' }, mk);
      D.drag(svg, mk, q => { u = Math.max(0, Math.min(1, (q.x - PX0) / (PX1 - PX0))); st.set(u * 100, true); draw(); });
      T(g, PX1, PY1 + 22, 'temps, du lever au coucher', 'dg-caption', 'end');
      T(g, PX0 + 6, PY0 + 4, 'fréquence reçue − fréquence émise', 'dg-caption');
      if (track) sf.set(Math.round(s.tune / 100) / 10, true);
      const args = [h, f, maxEl];
      ctx.readoutHtml(`<span>Décalage maintenant : ${D.val(s.now.shiftHz / 1000, 2, 'kHz', 'GLDoppler.at', args.concat([Math.round(s.now.el)]))} à une hauteur de ${D.val(s.now.el, 0, 'degrés', 'GLDoppler.at', args)}</span><span>${s.inBand ? 'Le signal est dans la bande du récepteur.' : '<b>Le signal sort de la bande du récepteur.</b>'} Part du passage captée : ${track ? 'tout le passage, le récepteur suit le signal' : D.val(s.fraction * 100, 0, '%', 'GLDoppler.fractionInBand', args.concat([minEl, Math.round(s.tune), bw]))}</span><span>Largeur de bande supposée : ${D.val(bw / 1000, 1, 'kHz', null, null)} (hypothèse) · durée du passage ${D.val(s.sum.durationS / 60, 1, 'min', 'GLDoppler.summary', args)}</span>`);
      ctx.emit(Object.assign({}, s, { shiftKHz: s.now.shiftHz / 1000 }));
    }
    draw();
    return { state, set(q) { if (q.maxEl) { maxEl = q.maxEl; ce.set(maxEl); } if (q.tune != null) { tune = q.tune; sf.set(tune / 1000, true); } draw(); },
      reveal() { track = true; return D.tween(0, 1, 3600, x => { u = x; st.set(u * 100, true); draw(); }, x => x); } };
  });

  /* ================================================================== batteryOrbits (D7) */
  D.register('batteryOrbits', (ctx, p) => {
    const B = root.GLBattery;
    const h = p.h || 500, n = p.n || 3, dodTarget = p.dod || 0.2;
    let load = p.load || 2, cap = p.cap || 4;
    const W = 760, H = 330, X0 = 70, X1 = 730, Y0 = 26, Y1 = 270;
    const svg = ctx.svgBox(W, H, 'Charge de la batterie sur trois tours : elle descend dans l’ombre et remonte au soleil.');
    const g = D.h('g', {}, svg);
    const sc = D.slider(ctx.controls, { label: 'Capacité de la batterie', min: 1, max: 40, step: 0.5, value: cap, digits: 1, unit: 'Wh' });
    sc.on(v => { cap = v; draw(); });
    const cl = D.choice(ctx.controls, 'Consommation moyenne (hypothèse)', [[1, '1 W'], [2, '2 W'], [4, '4 W']], load, v => { load = v; draw(); });
    // panels sized so that one orbit is balanced with the Atelier margin (×1,2): hypothesis written on the drawing
    const panelFor = l => l / (0.64 * (1 - P.eclipseFraction(h, 0))) * M.ENERGY_MARGIN;
    function state() {
      const r = B.orbits({ hKm: h, loadW: load, panelW: panelFor(load), capWh: cap, n });
      return { h, load, cap, panelW: panelFor(load), run: r, depth: B.depthPerEclipse(h, load, cap), drawWh: B.eclipseDrawWh(h, load), need: B.capacityWh(h, load, dodTarget), minSoc: r.minSoc, ok: B.depthPerEclipse(h, load, cap) <= dodTarget + 1e-9 };
    }
    function draw() {
      const s = state(); clear(g);
      const tMax = s.run.periodS * n, Xt = t => X0 + t / tMax * (X1 - X0), Ys = q => Y1 - q * (Y1 - Y0);
      for (let k = 0; k < n; k++) { const a = (k + 1 - s.run.eclipseFraction) * s.run.periodS, b = (k + 1) * s.run.periodS; D.h('rect', { x: Xt(a), y: Y0, width: Xt(b) - Xt(a), height: Y1 - Y0, class: 'dg-earth-night' }, g); T(g, (Xt(a) + Xt(b)) / 2, Y0 + 14, 'ombre', 'dg-caption', 'middle'); }
      D.h('line', { x1: X0, y1: Y1, x2: X1, y2: Y1, class: 'dg-ink' }, g);
      D.h('line', { x1: X0, y1: Y0, x2: X0, y2: Y1, class: 'dg-ink' }, g);
      [0, 0.5, 1].forEach(q => T(g, X0 - 8, Ys(q) + 4, D.fmt(q * 100, 0) + ' %', 'dg-label-mono', 'end'));
      for (let k = 1; k <= n; k++) T(g, Xt(k * s.run.periodS), Y1 + 18, 'tour ' + k, 'dg-label-mono', 'end');
      D.h('line', { x1: X0, y1: Ys(1 - dodTarget), x2: X1, y2: Ys(1 - dodTarget), class: 'dg-dash', style: 'stroke:var(--ink)' }, g);
      T(g, X0 + 6, Ys(1 - dodTarget) - 6, 'décharge visée (hypothèse)', 'dg-label');
      const pts = s.run.samples.filter((q, k) => k % 3 === 0).map(q => D.pt(Xt(q.t), Ys(q.soc)));
      D.h('polyline', { points: pts.join(' '), class: 'dg-curve', style: `stroke:${s.ok ? 'var(--ok)' : 'var(--mine)'};stroke-width:2.5` }, g);
      T(g, X0, H - 8, `Panneaux supposés : production moyenne égale à 1,2 fois la consommation (règle de l’Atelier), β = 0°, altitude ${D.fmt(h, 0)} km.`, 'dg-caption');
      ctx.readoutHtml(`<span>Énergie prise dans l’ombre : ${D.val(s.drawWh, 2, 'Wh', 'GLBattery.eclipseDrawWh', [h, load])} par tour</span><span>Profondeur de décharge à chaque ombre : ${D.val(s.depth * 100, 0, '%', 'GLBattery.depthPerEclipse', [h, load, cap])} ${s.ok ? '(sous la limite visée)' : '(<b>au-dessus de la limite visée</b>)'}</span><span>Capacité pour ne pas dépasser la limite : ${D.val(s.need, 1, 'Wh', 'GLBattery.capacityWh', [h, load, dodTarget])}</span>`);
      ctx.emit(Object.assign({}, s, { run: undefined }));
    }
    draw();
    return { state, set(q) { if (q.cap) { cap = q.cap; sc.set(cap, true); } if (q.load) { load = q.load; cl.set(load); } draw(); },
      reveal() { const goal = Math.min(40, Math.ceil(B.capacityWh(h, load, dodTarget) * 2) / 2); return D.tween(cap, goal, 1800, v => { cap = Math.round(v * 2) / 2; sc.set(cap, true); draw(); }, x => x); } };
  });

  /* ================================================================== beaconVolts (D7) */
  D.register('beaconVolts', (ctx, p) => {
    const B = root.GLBattery, R = root.GL_BEACONS || [];
    let which = p.which != null ? p.which : 'all';
    const W = 760, H = 330, X0 = 70, X1 = 730, Y0 = 24, Y1 = 270, V0 = 3.55, V1 = 4.1;
    const svg = ctx.svgBox(W, H, 'Tension de la batterie de GaindéSat-1A dans chacune des 277 balises reçues, au soleil (points pleins) et dans l’ombre (carrés vides).');
    const g = D.h('g', {}, svg);
    D.choice(ctx.controls, 'Mesures', [['all', 'Toutes'], [1, 'Au soleil'], [0, 'Dans l’ombre']], which, v => { which = v; draw(); });
    const t0 = Date.parse(R[0][0]), t1 = Date.parse(R[R.length - 1][0]);
    const Xt = t => X0 + (t - t0) / (t1 - t0) * (X1 - X0), Yv = v => Y1 - (v - V0) / (V1 - V0) * (Y1 - Y0);
    function state() {
      const sl = which === 'all' ? null : which;
      return { which, count: B.beaconStat(R, 'count', sl), min: B.beaconStat(R, 'min', sl), mean: B.beaconStat(R, 'mean', sl), at: B.beaconAt(R, 'min', sl) };
    }
    function draw() {
      const s = state(); clear(g);
      D.h('line', { x1: X0, y1: Y1, x2: X1, y2: Y1, class: 'dg-ink' }, g);
      D.h('line', { x1: X0, y1: Y0, x2: X0, y2: Y1, class: 'dg-ink' }, g);
      [3.6, 3.8, 4.0].forEach(v => { D.h('line', { x1: X0, y1: Yv(v), x2: X1, y2: Yv(v), class: 'dg-grid' }, g); T(g, X0 - 8, Yv(v) + 4, D.fmt(v, 1) + ' V', 'dg-label-mono', 'end'); });
      [Date.UTC(2025, 0, 1), Date.UTC(2025, 6, 1), Date.UTC(2026, 0, 1)].forEach(t => T(g, Xt(t), Y1 + 18, dfmt(t).replace(/^1 /, ''), 'dg-label-mono', 'middle'));
      R.forEach(r => {
        if (which !== 'all' && r[1] !== which) return;
        const x = Xt(Date.parse(r[0])), y = Yv(r[2]);
        if (r[1] === 1) D.h('circle', { cx: x, cy: y, r: 3.2, class: 'dg-ink-fill', style: 'opacity:0.7' }, g);
        else D.h('rect', { x: x - 3, y: y - 3, width: 6, height: 6, style: 'fill:var(--surface);stroke:var(--ink-2);stroke-width:1.2' }, g);
      });
      if (s.at) { const x = Xt(Date.parse(s.at[0])), y = Yv(s.at[2]); D.h('circle', { cx: x, cy: y, r: 9, class: 'dg-handle-ring' }, g); T(g, x + 12, y + 4, 'minimum', 'dg-label'); }
      T(g, X1, Y0 + 2, '● au soleil   □ dans l’ombre', 'dg-caption', 'end');
      const sl = which === 'all' ? null : which;
      ctx.readoutHtml(`<span>${D.val(s.count, 0, 'mesures', 'GLBattery.beaconStat', ['GL_BEACONS', 'count', sl], { src: 'satnogs' })} · moyenne ${D.val(s.mean, 2, 'V', 'GLBattery.beaconStat', ['GL_BEACONS', 'mean', sl], { src: 'satnogs' })}</span><span>Minimum : ${D.val(s.min, 2, 'V', 'GLBattery.beaconStat', ['GL_BEACONS', 'min', sl], { src: 'satnogs' })}${s.at ? `, le ${dfmt(Date.parse(s.at[0]))}, ${s.at[1] ? 'au soleil' : 'dans l’ombre'}` : ''}</span>`);
      ctx.emit(s);
    }
    draw();
    return { state, set(q) { if (q.which != null) which = q.which; draw(); } };
  });

  /* ================================================================== swathSweep (D8) */
  D.register('swathSweep', (ctx, p) => {
    const I = root.GLImaging;
    const h = p.h || 550, pixelUm = p.pixelUm || 5.5, px = p.px || 1024, maxDays = p.maxDays || 400;
    let focal = p.focalMm || 200, shownDay = Infinity;
    const reg = I.region(p.region || 'arachide');
    const W = 760, H = 380, X0 = 80, X1 = 700, Y0 = 40, Y1 = 320;
    const svg = ctx.svgBox(W, H, 'Les bandes photographiées par la caméra sur le bassin arachidier, orbite après orbite, jusqu’à ce que toute la zone soit couverte.');
    const g = D.h('g', {}, svg);
    const sl = D.slider(ctx.controls, { label: 'Focale de la caméra', min: 20, max: 600, step: 1, value: focal, unit: 'mm', log: true });
    sl.on(v => { focal = v; shownDay = Infinity; draw(); });
    const pad = 0.25, lw = reg.lonW - pad, le = reg.lonE + pad;
    const Xl = lon => X0 + (lon - lw) / (le - lw) * (X1 - X0);
    function state() {
      const gsd = P.gsd(h, pixelUm, focal), sw = I.swathKm(h, pixelUm, focal, px);
      const c = I.cover({ hKm: h, swathKm: sw, region: reg, maxDays });
      return { focal, gsd, swathKm: sw, days: c.days, strips: c.strips, worst: I.coverDays(h, sw, reg, 'worst', maxDays), revisit: M.revisitDays(h, sw, reg.lat) };
    }
    function draw() {
      const s = state(); clear(g);
      const dMax = isFinite(s.days) ? s.days : maxDays, Yd = d => Y0 + d / dMax * (Y1 - Y0);
      D.h('rect', { x: Xl(reg.lonW), y: Y0, width: Xl(reg.lonE) - Xl(reg.lonW), height: Y1 - Y0, style: 'fill:none;stroke:var(--ink);stroke-width:1.5' }, g);
      T(g, (Xl(reg.lonW) + Xl(reg.lonE)) / 2, Y0 - 22, 'bassin arachidier (approché)', 'dg-label', 'middle');
      ['thies', 'kaolack', 'kaffrine'].forEach(k => { const q = M.PLACES[k]; D.h('line', { x1: Xl(q.lon), y1: Y0 - 6, x2: Xl(q.lon), y2: Y0, class: 'dg-ink' }, g); T(g, Xl(q.lon), Y0 - 8, q.name, 'dg-caption', 'middle'); });
      T(g, X0 - 8, Y0 + 4, 'jour 0', 'dg-label-mono', 'end');
      T(g, X0 - 8, Y1 + 4, isFinite(s.days) ? 'jour ' + D.fmt(s.days, 0) : '> ' + maxDays + ' j', 'dg-label-mono', 'end');
      const lim = Math.min(shownDay, dMax);
      s.strips.filter(q => q.day <= lim).forEach(q => D.h('rect', { x: Xl(reg.lonW + q.a), y: Yd(q.day), width: Math.max(1, Xl(reg.lonW + q.b) - Xl(reg.lonW + q.a)), height: Math.max(2, (Y1 - Y0) / 120), style: 'fill:var(--mine);opacity:0.75' }, g));
      T(g, X1 + 8, Y0 + 12, 'temps', 'dg-caption'); D.h('line', { x1: X1 + 20, y1: Y0 + 20, x2: X1 + 20, y2: Y1, class: 'dg-thin' }, g);
      const days = isFinite(s.days) ? D.val(s.days, 0, 'jours', 'GLImaging.coverDays', [h, Math.round(s.swathKm * 10) / 10, 'arachide', 'phase0', maxDays]) : `plus de ${maxDays} jours`;
      const worst = isFinite(s.worst) ? D.val(s.worst, 0, 'jours', 'GLImaging.coverDays', [h, Math.round(s.swathKm * 10) / 10, 'arachide', 'worst', maxDays]) : `plus de ${maxDays} jours`;
      ctx.readoutHtml(`<span>Pixel au sol ${D.val(s.gsd, 1, 'm', 'GLPhysics.gsd', [h, pixelUm, Math.round(focal)])} · fauchée ${D.val(s.swathKm, 1, 'km', 'GLImaging.swathKm', [h, pixelUm, Math.round(focal), px])}</span><span>Tout le bassin couvert en ${days} (ce départ), ${worst} au pire</span><span>Revisite moyenne d’un point : ${D.val(s.revisit, 1, 'jours', 'GLMission.revisitDays', [h, Math.round(s.swathKm * 10) / 10, Math.round(reg.lat * 10) / 10])} · sans nuages (hypothèse)</span>`);
      ctx.emit(s);
    }
    draw();
    return { state, set(q) { if (q.focalMm) { focal = q.focalMm; sl.set(focal, true); } draw(); },
      reveal() { const s = state(), end = isFinite(s.days) ? s.days : maxDays; return D.tween(0, end, 2600, v => { shownDay = v; draw(); }, x => x).then(() => { shownDay = Infinity; draw(); }); } };
  });
})(window);
