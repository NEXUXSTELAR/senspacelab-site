/* SenSpaceLab v8 — diagrams of the engineer lessons E1 to E5 (data/cours-e1.js), on the GLDiagram API of
 * js/ui/diagram/core.js: register(name, factory(ctx, params) -> { state, set, reveal, dispose }).
 * Every number comes from an engine call (GLIng of js/core/ingenierie.js, GLMission, GLPhysics, GLDecay) and carries
 * the mark C through D.val.
 *   reqMargin   E1 : a requirement threshold against the value computed by the Atelier, relative margin, verdict
 *   frise1a     E2 : GaindéSat-1A from launch to re-entry: altitude of the published TLEs, published battery beacons
 *   reseauSol   E3 : ground stations on the map of Senegal, download capacity and longest wait
 *   walker      E4 : N satellites in one plane or in N planes, four days of contacts over Dakar
 *   stockage    E5 : store and forward from sensors at Bakel to Dakar: passes, on-board memory, latency
 * Needs GLDiagram, GLIng, GLMission, GLPhysics, GLDecay (+ GL_TLES, GL_BEACONS). The map draws the outline of Senegal
 * when topojson and GL_BORDERS_SN (data/eo/borders-sn.js) are loaded, the stations alone otherwise.
 * Classic script, file:// friendly. */
(function (root) {
  'use strict';
  const D = root.GLDiagram, I = root.GLIng;
  if (!D || !I) return;
  const P = root.GLPhysics, M = root.GLMission;
  const INK = 'var(--ink)', INK3 = 'var(--ink-3)', LINE = 'var(--line)', MINE = 'var(--mine)';
  const VERDICT = { ok: ['var(--ok)', 'var(--ok-tint)', 'tient'], warn: ['var(--warn)', 'var(--warn-tint)', 'limite'], ko: ['var(--ko)', 'var(--ko-tint)', 'échec'] };
  const clear = g => { while (g.firstChild) g.firstChild.remove(); };
  const T = (g, x, y, text, cls = 'dg-caption', anchor = 'start') => D.h('text', { x, y, class: cls, 'text-anchor': anchor }, g, text);
  const MOIS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
  const dfmt = t => { const d = new Date(t); return d.getUTCDate() + ' ' + MOIS[d.getUTCMonth()] + ' ' + d.getUTCFullYear(); };
  /** true when the diagram box is phone-sized. The lesson caps the figure height to keep the screen in view, so the widgets keep
   * their wide drawing on a phone and only drop secondary captions and thin out the ticks. */
  const isNarrow = ctx => { const w = (ctx.el.parentNode && ctx.el.parentNode.getBoundingClientRect().width) || ctx.el.getBoundingClientRect().width || 800; return w < 560; };
  const wait = ms => new Promise(r => setTimeout(r, D.reduced() ? 0 : ms));

  /* ------------------------------------------------------------------ reqMargin (E1) */
  D.register('reqMargin', (ctx, p) => {
    let target = p.target || 0.15, rb = p.rb || 2400;
    const NW = isNarrow(ctx), W = 760, H = 280, X0 = 70, X1 = 720, VMAX = 0.3;
    const svg = ctx.svgBox(W, H, 'Une barre : les données descendues chaque jour, calculées par l’Atelier ; un trait : le seuil de l’exigence ; la couleur dit si l’exigence tient.');
    const g = D.h('g', {}, svg);
    const st = D.slider(ctx.controls, { label: 'Seuil de l’exigence', min: 0.05, max: 0.3, step: 0.005, value: target, digits: 3, unit: 'Mo par jour' });
    st.on(v => { target = v; draw(); });
    const ch = D.choice(ctx.controls, 'Débit de descente', M.BITRATES.slice(0, 4).map(b => [b, D.fmt(b, 0) + ' bit/s']), rb, v => { rb = v; draw(); });
    const X = v => X0 + Math.min(v, VMAX) / VMAX * (X1 - X0);
    function state() {
      const m = I.designMetrics({ radio: { rb } });
      const margin = I.marginRel(m.downMBPerDay, target, 'high');
      return { target, rb, value: m.downMBPerDay, margin, marginPct: margin * 100, verdict: I.verdict(m.downMBPerDay, target, 'high'), minEl: m.linkMinElDeg, minutes: m.minutesPerDay };
    }
    function draw() {
      const s = state(); clear(g);
      const [col, tint, word] = VERDICT[s.verdict];
      T(g, X0, 34, 'Exigence : au moins ' + D.fmt(s.target, 3) + ' Mo par jour' + (NW ? '' : ' reçus à Dakar'), 'dg-label');
      if (!NW) T(g, X0, 58, 'métrique « données descendues par jour », calculée par l’Atelier (GLMission.evaluate)');
      // limit zone: met, but with less than the « limite » margin
      D.h('rect', { x: X(s.target), y: 92, width: Math.max(0, X(s.target * (1 + I.LIMIT_PCT / 100)) - X(s.target)), height: 60, style: 'fill:var(--warn-tint)' }, g);
      D.h('rect', { x: X0, y: 104, width: Math.max(2, X(s.value) - X0), height: 36, style: `fill:${col}` }, g);
      D.h('line', { x1: X(s.target), y1: 84, x2: X(s.target), y2: 160, style: `stroke:${INK};stroke-width:2;stroke-dasharray:5 4` }, g);
      T(g, X(s.target), 178, 'seuil', 'dg-label', 'middle');
      D.h('line', { x1: X0, y1: 200, x2: X1, y2: 200, style: `stroke:${INK};stroke-width:1` }, g);
      for (let v = 0; v <= VMAX + 1e-9; v += NW ? 0.1 : 0.05) { D.h('line', { x1: X(v), y1: 196, x2: X(v), y2: 204, style: `stroke:${INK};stroke-width:1` }, g); T(g, X(v), 222, D.fmt(v, 2), 'dg-label-mono', 'middle'); }
      T(g, X1, 246, 'Mo par jour', 'dg-caption', 'end');
      D.h('rect', { x: X0, y: 236, width: 150, height: 30, rx: 4, class: 'dg-verdict', 'data-ok': String(s.verdict !== 'ko'), style: `fill:${tint};stroke:${col}` }, g);
      T(g, X0 + 75, 256, 'Verdict : ' + word, 'dg-verdict-text', 'middle');
      ctx.readoutHtml(`<span>Valeur calculée : ${D.val(s.value, 3, 'Mo par jour', 'GLIng.designMetrics', [{ radio: { rb } }], { note: 'champ downMBPerDay' })}</span><span>Marge relative : ${D.val(s.marginPct, 0, '%', 'GLIng.marginRel', [Math.round(s.value * 1000) / 1000, s.target])}</span><span>La liaison passe au-dessus de ${D.val(s.minEl, 0, '°', 'GLMission.linkMinElevation', [500, { rb }, 'fixed', 'city'])} d’élévation</span>`);
      ctx.emit(s);
    }
    draw();
    return { state, set(q) { if (q.target) { target = q.target; st.set(target, true); } if (q.rb) { rb = q.rb; ch.set(rb); } draw(); },
      async reveal() { const sw = p.sweep || [2400, 4800]; for (const v of sw) { rb = v; ch.set(v); draw(); await wait(900); } } };
  });

  /* ------------------------------------------------------------------ frise1a (E2) */
  D.register('frise1a', (ctx, p) => {
    const G = root.GLDecay, s = G.series(root.GL_TLES || []), B = root.GL_BEACONS || [];
    const T0 = Date.parse('2024-08-16'), T1 = Date.parse('2026-01-21T04:56:00Z');   // launch (UN-SPIDER) and end (Le Soleil)
    const NDAYS = Math.round((T1 - T0) / 86400000);
    let day = p.day != null ? p.day : 120;
    const NW = isNarrow(ctx), W = 760, H = 330, X0 = 70, X1 = 730;
    const svg = ctx.svgBox(W, H, 'Frise de la mission GaindéSat-1A : en haut l’altitude tirée des éléments orbitaux publiés, en bas les tensions de batterie publiées, et les événements datés.');
    const g = D.h('g', {}, svg);
    const sl = D.slider(ctx.controls, { label: 'Date', min: 0, max: NDAYS, step: 1, value: day, format: v => dfmt(T0 + v * 86400000) });
    sl.on(v => { day = v; draw(); });
    const X = t => X0 + (t - T0) / (T1 - T0) * (X1 - X0);
    const HA = [150, 550], YA = h => 190 - (h - HA[0]) / (HA[1] - HA[0]) * 150;
    const VB = [3.5, 4.1], YV = v => 290 - (v - VB[0]) / (VB[1] - VB[0]) * 60;
    const EVENTS = [[T0, 'lancement'], [Date.parse('2025-08-23'), NW ? '' : 'trame publique, balise du lac de Guiers'], [T1, 'rentrée']];
    function state() {
      const t = T0 + day * 86400000;
      const alt = s.length && t >= s[0].t ? G.altitudeAt(s, t) : null;
      let near = null;
      for (const b of B) { const tb = Date.parse(b[0]); if (Math.abs(tb - t) <= 2 * 86400000 && (!near || Math.abs(tb - t) < Math.abs(Date.parse(near[0]) - t))) near = b; }
      return { day, t, alt, volts: near ? near[2] : null, voltsAt: near ? near[0] : null };
    }
    function draw() {
      const st = state(); clear(g);
      T(g, X0 - 6, 22, 'altitude moyenne (km)', 'dg-caption');
      for (const h of [200, 300, 400, 500]) { D.h('line', { x1: X0, y1: YA(h), x2: X1, y2: YA(h), style: `stroke:${LINE};stroke-width:1` }, g); T(g, X0 - 8, YA(h) + 4, String(h), 'dg-label-mono', 'end'); }
      D.h('polyline', { points: s.map(q => D.pt(X(q.t), YA(q.h))).join(' '), fill: 'none', style: `stroke:${INK};stroke-width:2` }, g);
      T(g, X0 - 6, 216, 'tension de batterie publiée (V)', 'dg-caption');
      for (const v of [3.6, 4.0]) { D.h('line', { x1: X0, y1: YV(v), x2: X1, y2: YV(v), style: `stroke:${LINE};stroke-width:1` }, g); T(g, X0 - 8, YV(v) + 4, D.fmt(v, 1), 'dg-label-mono', 'end'); }
      for (const b of B) D.h('circle', { cx: X(Date.parse(b[0])), cy: YV(b[2]), r: 2.2, style: `fill:${INK3}` }, g);
      D.h('line', { x1: X0, y1: 300, x2: X1, y2: 300, style: `stroke:${INK};stroke-width:1` }, g);
      EVENTS.forEach(([t, lab], k) => { D.h('line', { x1: X(t), y1: 294, x2: X(t), y2: 306, style: `stroke:${INK};stroke-width:1.5` }, g); T(g, X(t), 322, lab, 'dg-caption', k === 0 ? 'start' : k === EVENTS.length - 1 ? 'end' : 'middle'); });
      const xc = X(st.t);
      D.h('line', { x1: xc, y1: 30, x2: xc, y2: 300, style: `stroke:${MINE};stroke-width:2` }, g);
      if (st.alt != null) D.h('circle', { cx: xc, cy: YA(st.alt), r: 6, style: `fill:var(--surface);stroke:${MINE};stroke-width:2.5` }, g);
      const iso = new Date(st.t).toISOString().slice(0, 10);
      ctx.readoutHtml(`<span>${dfmt(st.t)}, jour ${D.fmt(st.day, 0)} après le lancement</span>`
        + `<span>${st.alt != null ? 'Altitude moyenne : ' + D.val(st.alt, 0, 'km', 'GLDecay.altitudeAt', ['GL_TLES', iso], { src: 'celestrak' }) : 'Pas encore de TLE dans le jeu de données à cette date.'}</span>`
        + `<span>${st.volts != null ? 'Tension de batterie publiée le ' + dfmt(Date.parse(st.voltsAt)) + ' : ' + D.val(st.volts, 2, 'V', 'GL_BEACONS', [st.voltsAt], { src: 'satnogs' }) : 'Aucune mesure de batterie publiée à deux jours près.'}</span>`);
      ctx.emit(st);
    }
    draw();
    return { state, set(q) { if (q.day != null) { day = q.day; sl.set(day, true); } draw(); },
      reveal() { return D.tween(0, NDAYS, 2600, v => { day = Math.round(v); sl.set(day, true); draw(); }, u => u); } };
  });

  /* ------------------------------------------------------------------ reseauSol (E3) */
  D.register('reseauSol', (ctx, p) => {
    const ALL = Object.keys(M.PLACES).filter(id => !M.PLACES[id].sea);
    let on = (p.stations || ['dakar']).filter(id => M.PLACES[id]);
    const W = 760, H = 380, LON = [-18, -11], LAT = [11.8, 17.2], CL = Math.cos(14.5 * Math.PI / 180), K = 400 / (7 * CL), MX = 12, MY = 24, NW = isNarrow(ctx);
    const svg = ctx.svgBox(W, H, 'Carte du Sénégal et de ses voisins : les capitales régionales où poser une station, et le cercle où le satellite doit être pour que la liaison passe.');
    const clipId = 'dg-e1-clip-' + Math.random().toString(36).slice(2, 8);
    const defs = D.h('defs', {}, svg), cp = D.h('clipPath', { id: clipId }, defs);
    D.h('rect', { x: MX, y: MY, width: (LON[1] - LON[0]) * K * CL, height: (LAT[1] - LAT[0]) * K }, cp);
    const g = D.h('g', {}, svg);
    const X = lon => MX + (lon - LON[0]) * K * CL, Y = lat => MY + (LAT[1] - lat) * K;
    const presets = [['dakar', 'Dakar seule'], ['dakar|saintlouis|ziguinchor', 'Trois stations'], [ALL.join('|'), 'Les quatorze capitales']];
    const ch = D.choice(ctx.controls, 'Réseau', presets.map(([v, l]) => [v, l]), on.join('|'), v => { on = v.split('|'); draw(); });
    let outline = null;
    try {
      if (root.topojson && root.GL_BORDERS_SN) {
        const fc = root.topojson.feature(root.GL_BORDERS_SN, root.GL_BORDERS_SN.objects.countries);
        outline = fc.features.map(f => ({ sn: f.id === '686', d: (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates).map(poly => poly.map(ring => 'M' + ring.map(c => D.pt(X(c[0]), Y(c[1]))).join('L') + 'Z').join('')).join('') }));
      }
    } catch (e) { outline = null; }
    function state() {
      const m = I.stationsCapacity(on);
      return { stations: on.slice(), n: on.length, kB: m.downMBPerDay * 1000, minutes: m.minutesPerDay, maxGapH: m.maxGapH, minEl: m.linkMinElDeg,
        kB1: I.stationsCapacity('dakar').downMBPerDay * 1000 };
    }
    function draw() {
      const s = state(); clear(g);
      D.h('rect', { x: MX, y: MY, width: (LON[1] - LON[0]) * K * CL, height: (LAT[1] - LAT[0]) * K, style: `fill:none;stroke:${LINE};stroke-width:1` }, g);
      const mapG = D.h('g', { 'clip-path': 'url(#' + clipId + ')' }, g);
      if (outline) outline.forEach(o => D.h('path', { d: o.d, style: `fill:${o.sn ? 'var(--surface-2)' : 'none'};stroke:${o.sn ? INK : INK3};stroke-width:${o.sn ? 1.5 : 0.8}` }, mapG));
      const rKm = P.footprintRadiusKm(500, s.minEl == null ? 10 : s.minEl);
      for (const id of s.stations) {
        const q = M.PLACES[id], rLat = rKm / 111.2, rLon = rKm / (111.2 * Math.cos(q.lat * Math.PI / 180));
        D.h('ellipse', { cx: X(q.lon), cy: Y(q.lat), rx: rLon * K * CL, ry: rLat * K, style: `fill:${MINE};fill-opacity:0.06;stroke:${MINE};stroke-width:1;opacity:0.7` }, mapG);
      }
      for (const id of ALL) {
        const q = M.PLACES[id], isOn = s.stations.includes(id);
        const b = D.h('g', { class: 'dg-obj', role: 'button', tabindex: 0, 'aria-pressed': String(isOn), 'aria-label': 'Station à ' + q.name }, g);
        D.h('circle', { cx: X(q.lon), cy: Y(q.lat), r: 12, style: 'fill:transparent' }, b);
        D.h('circle', { cx: X(q.lon), cy: Y(q.lat), r: 5, style: `fill:${isOn ? MINE : 'var(--surface)'};stroke:${isOn ? MINE : INK};stroke-width:1.5` }, b);
        const tog = () => { on = isOn ? on.filter(x => x !== id) : on.concat(id); if (!on.length) on = [id]; ch.set(null); draw(); };
        b.addEventListener('click', tog);
        b.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tog(); } });
      }
      const dk = M.PLACES.dakar; T(g, X(dk.lon) - 10, Y(dk.lat) - 9, 'Dakar', 'dg-label', 'end');
      // right: capacity bars
      const BX = 430, BY = 0, BW = 290, kMax = Math.max(s.kB, s.kB1) * 1.6;
      T(g, BX, BY + 40, 'Capacité de descente par jour', 'dg-label');
      const bar = (y, v, lab, mine) => { D.h('rect', { x: BX, y, width: Math.max(2, v / kMax * BW), height: 26, style: `fill:${mine ? MINE : INK3}` }, g); T(g, BX, y - 6, lab, 'dg-caption'); };
      bar(BY + 80, s.kB1, 'Dakar seule', false);
      bar(BY + 150, s.kB, s.n === 1 ? 'Ton réseau : une station' : 'Ton réseau : ' + s.n + ' stations', true);
      if (!NW) T(g, BX, BY + 220, 'Touche une capitale pour y poser', 'dg-caption'); if (!NW) T(g, BX, BY + 240, 'ou retirer une station.', 'dg-caption');
      if (!NW) T(g, BX, BY + 280, 'Zone teintée : où le satellite doit être', 'dg-caption'); if (!NW) T(g, BX, BY + 300, 'pour que la liaison passe ; son rayon,', 'dg-caption'); if (!NW) T(g, BX, BY + 320, 'environ ' + D.fmt(rKm, 0) + ' km, dépasse la carte.', 'dg-caption');
      const a = [s.stations, {}];
      ctx.readoutHtml(`<span>Capacité : ${D.val(s.kB, 0, 'ko par jour', 'GLIng.stationsCapacity', a, { note: 'champ downMBPerDay × 1 000' })}, soit ${D.val(s.kB / s.kB1, 2, '× Dakar seule', 'GLIng.capacityRatio', [s.stations.join('|'), 'dakar'])}</span><span>Liaison utile : ${D.val(s.minutes, 1, 'min par jour', 'GLIng.stationsCapacity', a)}</span><span>Plus longue attente : ${D.val(s.maxGapH, 1, 'h', 'GLIng.stationsCapacity', a)}</span>`);
      ctx.emit(s);
    }
    draw();
    return { state, set(q) { if (q.stations) { on = q.stations.slice(); ch.set(null); } draw(); },
      async reveal() { const target = (p.stations || ALL).slice(); on = ['dakar']; draw(); for (const id of target) { if (!on.includes(id)) { on = on.concat(id); draw(); await wait(160); } } ch.set(on.length === ALL.length ? ALL.join('|') : null); } };
  });

  /* ------------------------------------------------------------------ walker (E4) */
  D.register('walker', (ctx, p) => {
    let N = p.n || 2, layout = p.layout || 'planes';
    const NW = isNarrow(ctx), W = 760, H = 300, CX = 130, CY = 150, RE = 70, RO = 105, TX0 = 290, TX1 = 735, TY = 0, DAYS = 4;
    const svg = ctx.svgBox(W, H, 'À gauche, la Terre vue du pôle Nord et les plans d’orbite ; à droite, quatre jours de contacts avec Dakar et la plus longue attente.');
    const g = D.h('g', {}, svg);
    const sn = D.slider(ctx.controls, { label: 'Satellites', min: 1, max: 8, step: 1, value: N });
    sn.on(v => { N = v; draw(); });
    const ch = D.choice(ctx.controls, 'Placement', [['plane', 'Tous dans un plan'], ['planes', 'Un plan chacun']], layout, v => { layout = v; draw(); });
    function state() {
      const r = I.walker(N, layout);
      return { N, layout, maxGapH: r.maxGapH, meanGapH: r.meanGapH, naiveH: I.naiveGapH(N), contactsPerDay: r.contactsPerDay, contacts: r.contacts };
    }
    function draw() {
      const s = state(); clear(g);
      D.h('circle', { cx: CX, cy: CY, r: RE, class: 'dg-earth' }, g);
      if (!NW) T(g, 20, 24, 'Terre vue du pôle Nord', 'dg-caption');
      const planes = layout === 'plane' ? 1 : N, per = layout === 'plane' ? N : 1, dR = 180 / planes;
      for (let k = 0; k < planes; k++) {
        const a = (dR * k) * Math.PI / 180, ux = Math.cos(a), uy = Math.sin(a);
        D.h('line', { x1: CX - RO * ux, y1: CY - RO * uy, x2: CX + RO * ux, y2: CY + RO * uy, style: `stroke:${INK3};stroke-width:1.5` }, g);
        for (let j = 0; j < per; j++) {
          const u = 2 * Math.PI * (j + (k % 2) * 0.5) / per + 0.3, c = Math.cos(u), back = Math.sin(u) < 0;
          D.h('circle', { cx: CX + RO * c * ux, cy: CY + RO * c * uy, r: 5.5, style: back ? `fill:var(--surface);stroke:${MINE};stroke-width:2` : `fill:${MINE};stroke:var(--surface);stroke-width:1.5` }, g);
        }
      }
      T(g, CX, 285, planes === 1 ? 'un plan d’orbite' : planes + ' plans d’orbite', 'dg-label', 'middle');
      // timeline
      const Xt = t => TX0 + t / (DAYS * 86400) * (TX1 - TX0);
      const tl = D.h('g', { transform: 'translate(0,' + TY + ')' }, g);
      T(tl, TX0, 60, 'Contacts avec Dakar', 'dg-label');
      D.h('line', { x1: TX0, y1: 130, x2: TX1, y2: 130, style: `stroke:${INK};stroke-width:1` }, tl);
      for (let d = 0; d <= DAYS; d++) { D.h('line', { x1: Xt(d * 86400), y1: 124, x2: Xt(d * 86400), y2: 136, style: `stroke:${INK};stroke-width:1` }, tl); if (d < DAYS) T(tl, Xt(d * 86400 + 43200), 156, 'jour ' + (d + 1), 'dg-caption', 'middle'); }
      let gap = null;
      s.contacts.forEach((c, i) => {
        D.h('rect', { x: Xt(c.start), y: 100, width: Math.max(2, Xt(c.end) - Xt(c.start)), height: 26, style: `fill:${INK}` }, tl);
        if (i > 0) { const w = c.start - s.contacts[i - 1].end; if (!gap || w > gap.w) gap = { w, a: s.contacts[i - 1].end, b: c.start }; }
      });
      if (gap) { D.h('rect', { x: Xt(gap.a), y: 176, width: Xt(gap.b) - Xt(gap.a), height: 8, style: `fill:${MINE}` }, tl); T(tl, (Xt(gap.a) + Xt(gap.b)) / 2, 204, 'plus longue attente', 'dg-label', 'middle'); }
      const args = [N, layout];
      ctx.readoutHtml(`<span>Plus longue attente : ${D.val(s.maxGapH, 1, 'h', 'GLIng.maxGapH', args, { note: 'quatre jours simulés, élévation minimale 10°' })}</span><span>Attente moyenne : ${D.val(s.meanGapH, 1, 'h', 'GLIng.meanGapH', args)}</span><span>Estimation naïve (un satellite ÷ N) : ${D.val(s.naiveH, 1, 'h', 'GLIng.naiveGapH', [N])}</span>`);
      ctx.emit(s);
    }
    draw();
    return { state, set(q) { if (q.n) { N = q.n; sn.set(N, true); } if (q.layout) { layout = q.layout; ch.set(layout); } draw(); },
      async reveal() { for (let k = 1; k <= (p.n || 4); k++) { N = k; sn.set(k, true); draw(); await wait(500); } } };
  });

  /* ------------------------------------------------------------------ stockage (E5) */
  D.register('stockage', (ctx, p) => {
    let sensors = p.sensors || 50, ant = p.ant || 'fixed';
    const NW = isNarrow(ctx), W = 760, H = 320, X0 = NW ? 100 : 150, X1 = 735;
    const svg = ctx.svgBox(W, H, 'Quatre jours : les passages au-dessus des capteurs de Bakel, les liaisons avec Dakar, et la mémoire de bord qui se remplit puis se vide.');
    const g = D.h('g', {}, svg);
    const ss = D.slider(ctx.controls, { label: 'Capteurs au bord du fleuve', min: 10, max: 400, step: 10, value: sensors });
    ss.on(v => { sensors = v; draw(); });
    const ch = D.choice(ctx.controls, 'Station de Dakar', [['fixed', 'Antenne fixe, en ville'], ['yagi', 'Yagi, à la campagne']], ant, v => { ant = v; draw(); });
    const opts = () => ({ sensor: 'bakel', stations: ['dakar'], sensors, bytesPerMsg: 40, periodH: 1, ant, env: ant === 'yagi' ? 'quiet' : 'city' });
    function state() {
      const r = I.storeForward(opts());
      return { sensors, ant, needKB: r.producedBytesPerDay / 1000, capKB: r.downCapacityBytesPerDay / 1000, meanLatencyH: r.meanLatencyH, maxLatencyH: r.maxLatencyH,
        onboardKB: r.maxOnboardBytes / 1000, delivered: r.deliveredRatio, run: r };
    }
    function draw() {
      const s = state(), r = s.run; clear(g);
      const total = r.days * 86400, Xt = t => X0 + t / total * (X1 - X0);
      const row = (y, label, list) => { T(g, X0 - 10, y + 15, label, 'dg-caption', 'end'); D.h('line', { x1: X0, y1: y + 20, x2: X1, y2: y + 20, style: `stroke:${LINE};stroke-width:1` }, g); list.forEach(c => D.h('rect', { x: Xt(c.start), y, width: Math.max(2, Xt(c.end) - Xt(c.start)), height: 20, style: `fill:${INK}` }, g)); };
      row(30, NW ? 'Bakel' : 'capteurs (Bakel)', r.collects);
      row(80, NW ? 'Dakar' : 'station (Dakar)', r.downs);
      const top = 140, bot = 270, vmax = Math.max(1, ...r.trace.onboard);
      T(g, X0 - 10, top + 10, 'mémoire', 'dg-caption', 'end'); T(g, X0 - 10, top + 28, 'de bord', 'dg-caption', 'end');
      const pts = r.trace.t.map((t, i) => D.pt(Xt(t), bot - r.trace.onboard[i] / vmax * (bot - top)));
      D.h('polyline', { points: pts.join(' '), fill: 'none', style: `stroke:${MINE};stroke-width:2` }, g);
      D.h('line', { x1: X0, y1: bot, x2: X1, y2: bot, style: `stroke:${INK};stroke-width:1` }, g);
      T(g, NW ? X1 : X0 + 4, top - 4, 'pic : ' + D.fmt(vmax / 1000, 0) + ' ko', 'dg-label-mono', NW ? 'end' : 'start');
      for (let d = 0; d <= r.days; d++) { D.h('line', { x1: Xt(d * 86400), y1: bot - 5, x2: Xt(d * 86400), y2: bot + 5, style: `stroke:${INK};stroke-width:1` }, g); if (d < r.days) T(g, Xt(d * 86400 + 43200), bot + 24, 'jour ' + (d + 1), 'dg-caption', 'middle'); }
      const over = s.needKB > s.capKB, a = [opts()];
      ctx.readoutHtml(`<span>Produit : ${D.val(s.needKB, 0, 'ko par jour', 'GLIng.sensorBytesPerDay', [sensors, 40, 1])} ; capacité de Dakar : ${D.val(s.capKB, 0, 'ko par jour', 'GLIng.storeForward', a, { note: 'champ downCapacityBytesPerDay' })}${over ? ' : la file d’attente grandit' : ''}</span><span>Attente d’un message : ${D.val(s.meanLatencyH, 1, 'h en moyenne', 'GLIng.storeForward', a, { note: 'champ meanLatencyH' })}, ${D.val(s.maxLatencyH, 1, 'h au plus', 'GLIng.storeForward', a, { note: 'champ maxLatencyH' })}</span><span>Mémoire de bord nécessaire : ${D.val(s.onboardKB, 0, 'ko', 'GLIng.storeForward', a, { note: 'champ maxOnboardBytes' })}${s.delivered < 1 ? ' ; ' + D.fmt(s.delivered * 100, 0) + ' % des messages arrivés dans la fenêtre simulée' : ''}</span>`);
      const out = Object.assign({}, s); delete out.run;
      ctx.emit(out);
    }
    draw();
    return { state() { const s = state(); delete s.run; return s; }, set(q) { if (q.sensors) { sensors = q.sensors; ss.set(sensors, true); } if (q.ant) { ant = q.ant; ch.set(ant); } draw(); },
      reveal() { return D.tween(50, p.sensors || 200, 1600, v => { sensors = Math.round(v / 10) * 10; ss.set(sensors, true); draw(); }, u => u); } };
  });
})(window);
