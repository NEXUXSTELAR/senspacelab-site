/* Simulation: how GPS works (2-D trilateration on a map of Senegal, and a 3-D globe view).
 * Engine: GLGnss (tests/unit/gnss.test.js) on top of GLPhysics.trilaterate / clockErrorToDistanceKm.
 * Plane model: the Mercator map itself; km = map pixels * kmPerPx (scale at the centre latitude). The défis are played there.
 * Globe view (intégration Z6): a SCHEMATIC GPS constellation (24 satellites, 6 planes at 55°, 20 200 km, frozen at one
 * instant), the n listened satellites chosen among those seen from the hidden town, their distance spheres (true 3-D
 * distance + c·δt) and the circles where these spheres cut the ground. orbite-scene.js and three.js load on demand;
 * render on demand (nothing turns by itself), paused on the map, map kept when WebGL is missing.
 * Progress id 'gps', défis unchanged. Address parameters: clk (µs, nearest step), n (1..3), vue (2d default | 3d). */
(function () {
  'use strict';
  const ME = document.currentScript;
  const P = window.GLPhysics, G = window.GLGnss, S = window.GLSim;
  const $ = s => document.querySelector(s);
  const f0 = n => S.fmt(n, 0), f1 = n => S.fmt(n, 1), f3 = n => S.fmt(n, 3);
  const NS = 'http://www.w3.org/2000/svg';

  // Places where the phone can hide (lon, lat); used only to draw, never displayed as numbers.
  const TOWNS = [['Tambacounda', -13.67, 13.77], ['Kaolack', -16.07, 14.15], ['Saint-Louis', -16.49, 16.03], ['Ziguinchor', -16.27, 12.58], ['Matam', -13.26, 15.66], ['Touba', -15.88, 14.85], ['Kédougou', -12.18, 12.56]];
  const SATS = [
    { id: 'A', lon: -19.5, lat: 14.1, tone: 'accent' },
    { id: 'B', lon: -10.9, lat: 13.95, tone: 'imagined' },
    { id: 'C', lon: -15.4, lat: 17.0, tone: 'tint' },
  ];
  const CLK = [0, 0.1, 0.5, 1, 2, 5, 10, 50, 100, 500, 1000]; // µs
  const HIT_KM = 15;

  const list = [
    { id: 'trois', title: 'Retrouve le téléphone avec 3 cercles', hint: 'Clique sur la carte là où les 3 cercles se croisent', points: 10 },
    { id: 'deux', title: 'Montre pourquoi 2 satellites ne suffisent pas', hint: 'Écoute seulement A et B, puis clique sur un croisement', points: 20 },
    { id: 'horloge', title: 'Mesure l’effet d’une erreur d’horloge de 1 µs', hint: '3 satellites, horloge décalée d’un millionième de seconde', points: 20 },
  ];
  const ch = S.challenges('gps', list, $('[data-challenges]'));
  const res = $('[data-result]'), big = $('[data-result-big]'), txt = $('[data-result-text]'), exp = $('[data-expert-box]');
  const tbody = $('[data-sat-table] tbody');

  const state = { n: 3, clkUs: 0, town: 0, guess: null, found: false, message: null };

  /* ------------------------------------------------------------ globe view: markup injected (the page is the 2D map) */
  (function inject() {
    const tb = $('.gl-toolbar'), next = tb && tb.querySelector('[data-sim-next]');
    if (tb && !tb.querySelector('[data-view]')) {
      const sep = document.createElement('span'); sep.className = 'gl-tool-sep';
      const seg = document.createElement('div'); seg.className = 'gl-seg ins-view'; seg.setAttribute('role', 'group'); seg.setAttribute('aria-label', 'Vue'); seg.setAttribute('data-view', '');
      seg.innerHTML = '<button type="button" data-value="3d" aria-pressed="false" data-tip="La constellation autour de la Terre, en relief">Globe</button><button type="button" data-value="2d" aria-pressed="false" data-tip="La carte du Sénégal, où se jouent les défis">Carte</button>';
      const at = next ? next.nextSibling : tb.firstChild;
      tb.insertBefore(sep, at); tb.insertBefore(seg, at);
    }
    const map = $('[data-gps-map]');
    if (map) { map.setAttribute('data-2d', ''); if (!$('[data-3d]')) { const h = document.createElement('div'); h.className = 'ins-3d'; h.setAttribute('data-3d', ''); map.after(h); } }
  })();
  const note = $('.ins-scene-note'), legend = $('.ins-legend');
  const NOTE_2D = note ? note.textContent : '', LEGEND_2D = legend ? legend.innerHTML : '';
  const NOTE_3D = 'Constellation schématique : 24 satellites à 20 200 km, figés à un instant. Chaque sphère de distance coupe le sol selon un cercle (distances vraies en 3D, pas le modèle à plat de la carte). Une erreur d’horloge se voit ici à partir de 100 µs environ. Les défis se jouent sur la carte.';
  const LEGEND_3D = '<span class="ins-lg ins-lg-text"><i></i>cercle au sol d’une sphère de distance</span><span class="ins-lg ins-lg-dot ins-lg-text"><i></i>autres satellites GPS</span>';
  const paint = () => { const c = S.colors(); SATS.forEach(x => { x.color = c[x.tone]; }); return c; };
  let COL = paint(), ctl = null;

  /* ------------------------------------------------------------ map */
  const svgEl = $('[data-gps-map]'), svg = d3.select(svgEl);
  const countries = topojson.feature(WORLD50, WORLD50.objects.countries).features;
  const SN = countries.find(f => f.id === '686');
  const NEIGH = countries.filter(f => ['478', '466', '324', '624', '270'].includes(f.id));
  let proj = null, kmPerPx = 1, W = 0, H = 0;
  const gBase = svg.append('g'), gCircles = svg.append('g'), gMarks = svg.append('g'), gSats = svg.append('g');

  const toKm = ([x, y]) => ({ x: x * kmPerPx, y: y * kmPerPx });
  const toPx = p => [p.x / kmPerPx, p.y / kmPerPx];
  const satKm = s => toKm(proj([s.lon, s.lat]));
  const truthKm = () => { const t = TOWNS[state.town]; return toKm(proj([t[1], t[2]])); };

  function layout() {
    const r = svgEl.getBoundingClientRect(); W = r.width; H = r.height;
    svg.attr('viewBox', `0 0 ${W} ${H}`);
    const narrow = W < 640;
    const top = narrow ? 120 : 150, bottom = narrow ? 80 : 96;
    const region = { type: 'MultiPoint', coordinates: [[-20.2, 17.3], [-10.4, 11.2]] };
    proj = d3.geoMercator().fitExtent([[16, top], [W - 16, H - bottom]], region);
    const lat0 = 14.5 * P.D2R;
    kmPerPx = P.C.R_EARTH_MEAN * Math.cos(lat0) / proj.scale();
    const path = d3.geoPath(proj);
    gBase.selectAll('*').remove();
    gBase.append('rect').attr('width', W).attr('height', H).attr('fill', 'transparent').attr('class', 'gp-hit');
    gBase.append('g').selectAll('path').data(NEIGH).join('path').attr('d', path).attr('class', 'gp-land-other');
    gBase.append('path').datum(SN).attr('d', path).attr('class', 'gp-land-sn');
    const lbl = (t, lon, lat, cls) => { const [x, y] = proj([lon, lat]); gBase.append('text').attr('x', x).attr('y', y).attr('class', cls || 'gp-lbl').attr('text-anchor', 'middle').text(t); };
    lbl('Mauritanie', -13.0, 16.95); lbl('Mali', -11.2, 14.9); lbl('Guinée', -12.6, 11.75); lbl('Océan Atlantique', -18.5, 11.5, 'gp-lbl gp-sea');
    if (!narrow) lbl('Sénégal', -14.6, 14.55, 'gp-lbl gp-lbl-sn');
    // 100 km scale bar
    const px100 = 100 / kmPerPx;
    if (!narrow) {
      gBase.append('line').attr('x1', 24).attr('x2', 24 + px100).attr('y1', top + 100).attr('y2', top + 100).attr('class', 'gp-scale');
      gBase.append('text').attr('x', 24 + px100 / 2).attr('y', top + 92).attr('text-anchor', 'middle').attr('class', 'gp-lbl').text('100 km');
    }
    draw();
  }

  function measures() {
    const sats = SATS.slice(0, state.n).map(s => Object.assign(satKm(s), { s }));
    const m = G.measure(sats, truthKm(), state.clkUs * 1e-6);
    return m.map((c, i) => Object.assign(c, { s: sats[i].s }));
  }

  function draw() {
    if (!proj) return;
    const m = measures(), truth = truthKm();
    // circles
    gCircles.selectAll('*').remove();
    for (const c of m) {
      const [x, y] = toPx(c);
      gCircles.append('circle').attr('cx', x).attr('cy', y).attr('r', c.d / kmPerPx).attr('class', 'gp-circle').attr('stroke', c.s.color);
    }
    // marks: guess, ambiguity points, fix, truth
    gMarks.selectAll('*').remove();
    const ex = document.documentElement.classList.contains('expert');
    if (state.n === 2 && (ch.isDone('deux') || ex)) {
      for (const p of G.circleIntersections(m[0], m[1])) { const [x, y] = toPx(p); gMarks.append('circle').attr('cx', x).attr('cy', y).attr('r', 9).attr('class', 'gp-cand'); }
    }
    let fix = null;
    if (state.n === 3) fix = G.fix(m);
    if (fix && state.found) { const [x, y] = toPx(fix); cross(gMarks, x, y, COL.mine, 8); }
    if (state.found) {
      const [x, y] = toPx(truth);
      gMarks.append('circle').attr('cx', x).attr('cy', y).attr('r', 6).attr('class', 'gp-truth');
      gMarks.append('text').attr('x', x + 10).attr('y', y - 10).attr('class', 'gp-lbl gp-lbl-truth').text(TOWNS[state.town][0]);
    }
    if (state.guess) { const [x, y] = toPx(state.guess); pin(gMarks, x, y); }
    // satellites
    gSats.selectAll('*').remove();
    SATS.forEach((s, i) => {
      const [x, y] = proj([s.lon, s.lat]), on = i < state.n;
      const g = gSats.append('g').attr('class', 'gp-sat' + (on ? '' : ' off')).attr('transform', `translate(${x},${y})`).attr('tabindex', 0).attr('role', 'button')
        .attr('aria-label', `Satellite ${s.id} : fais-le glisser, ou utilise les flèches du clavier`).datum(s);
      g.append('rect').attr('x', -17).attr('y', -4).attr('width', 10).attr('height', 8).attr('fill', s.color);
      g.append('rect').attr('x', 7).attr('y', -4).attr('width', 10).attr('height', 8).attr('fill', s.color);
      g.append('rect').attr('x', -7).attr('y', -7).attr('width', 14).attr('height', 14).attr('rx', 2).attr('fill', COL.text);
      g.append('text').attr('y', -14).attr('text-anchor', 'middle').attr('class', 'gp-sat-lbl').attr('fill', s.color).text(s.id);
      g.append('circle').attr('r', 24).attr('fill', 'transparent');
    });
    bindSats();
    panel(m, fix);
    drawLoupe(m, fix, truth);
    if (s3 && ctl && ctl.mode === '3d') update3d();
  }
  function cross(g, x, y, c, r) {
    g.append('path').attr('d', `M${x - r},${y - r}L${x + r},${y + r}M${x - r},${y + r}L${x + r},${y - r}`).attr('stroke', c).attr('stroke-width', 3).attr('stroke-linecap', 'round');
  }
  function pin(g, x, y) {
    g.append('path').attr('d', `M${x},${y} l-7,-14 a8,8 0 1,1 14,0 z`).attr('class', 'gp-pin');
  }

  /* ------------------------------------------------------------ panel */
  function panel(m, fix) {
    tbody.innerHTML = m.map(c => `<tr><th scope="row"><i class="gp-dot" style="background:${c.s.color}"></i>${c.s.id}</th><td>${f3(c.dt * 1000)} ms</td><td>${f0(c.d)} km</td></tr>`).join('');
    const bias = P.clockErrorToDistanceKm(state.clkUs * 1e-6);
    const lines = [
      `<span class="k">c</span> = 299 792,458 km/s`,
      ...m.map(c => `<span class="k">d ${c.s.id}</span> = c × ${f3(c.dt * 1000)} ms = <span class="v">${f1(c.d)} km</span>`),
      `<span class="k">c × δt</span> = 299 792,458 × ${S.fmt(state.clkUs, state.clkUs < 1 ? 1 : 0)} µs = <span class="v">${bias < 1 ? f0(bias * 1000) + ' m' : f1(bias) + ' km'}</span>`,
    ];
    if (fix) {
      const err = G.dist(fix, truthKm());
      lines.push(`<span class="k">écart point calculé</span> = <span class="v">${err < 1 ? f0(err * 1000) + ' m' : f1(err) + ' km'}</span>`);
      lines.push(`<span class="k">résidu (cercles qui ne se croisent pas)</span> = <span class="v">${fix.rms < 1 ? f0(fix.rms * 1000) + ' m' : f1(fix.rms) + ' km'}</span>`);
    }
    exp.innerHTML = lines.join('<br>');
    // 1 µs challenge: read the effect
    if (state.n === 3 && state.clkUs === 1 && fix) {
      const err = G.dist(fix, truthKm());
      ch.complete('horloge');
      setResult('warn', `${f0(bias * 1000)}<small>m</small>`, `Avec 1 µs d'erreur, chaque distance est trop longue de ${f0(bias * 1000)} m. Les 3 cercles ne se croisent plus en un seul point ; le point calculé s'écarte de ${f0(err * 1000)} m.`);
    } else if (state.message) setResult(...state.message);
    else if (state.clkUs > 0 && state.n === 3 && fix) {
      const err = G.dist(fix, truthKm());
      setResult('warn', err < 1 ? `${f0(err * 1000)}<small>m</small>` : `${f0(err)}<small>km</small>`, `Erreur d'horloge de ${S.fmt(state.clkUs, state.clkUs < 1 ? 1 : 0)} µs : chaque distance est fausse de ${bias < 1 ? f0(bias * 1000) + ' m' : f0(bias) + ' km'}.`);
    } else setResult('', '?', state.n === 1 ? 'Un seul satellite : le téléphone peut être n’importe où sur le cercle.' : 'Clique sur la carte à l’endroit où, d’après les cercles, se trouve le téléphone.');
  }
  function setResult(cls, b, t) { if (cls) res.dataset.state = cls; else delete res.dataset.state; big.innerHTML = b; txt.textContent = t; if (ctl) ctl.refresh(); }

  /* ------------------------------------------------------------ guessing */
  function guessAt(km) {
    state.guess = km;
    const m = measures(), truth = truthKm(), dTruth = G.dist(km, truth);
    if (state.n === 2) {
      const pts = G.circleIntersections(m[0], m[1]);
      const hit = pts.find(p => G.dist(p, km) < HIT_KM);
      if (hit) {
        ch.complete('deux');
        state.message = ['warn', '2 points', 'Ce croisement colle aux deux distances… mais l’autre croisement aussi. Avec 2 satellites, le téléphone hésite entre deux endroits : il en faut un 3e.'];
      } else state.message = ['ko', `${f0(dTruth)}<small>km</small>`, 'Ce point n’est pas sur les deux cercles à la fois. Vise un croisement.'];
    } else if (state.n === 3) {
      if (dTruth < HIT_KM) {
        state.found = true; ch.complete('trois');
        state.message = ['ok', 'Trouvé', `Le téléphone d’Awa est à ${TOWNS[state.town][0]}. Ta réponse est à ${f0(dTruth)} km du vrai point.`];
      } else state.message = ['ko', `${f0(dTruth)}<small>km</small>`, 'Raté : à cet endroit, les distances ne collent pas avec les 3 cercles.'];
    } else state.message = ['warn', '∞', 'Un seul cercle : tous ses points sont possibles. Ajoute des satellites.'];
    draw();
  }
  svg.on('click', e => {
    if (e.target.closest && e.target.closest('.gp-sat')) return;
    const [x, y] = d3.pointer(e, svgEl);
    guessAt(toKm([x, y]));
  });

  /* ------------------------------------------------------------ dragging satellites */
  function bindSats() {
    gSats.selectAll('.gp-sat').call(d3.drag().on('drag', (e, s) => {
      const ll = proj.invert([e.x, e.y]); s.lon = ll[0]; s.lat = ll[1]; state.message = null; draw();
    })).on('keydown', (e, s) => {
      const k = { ArrowLeft: [-0.2, 0], ArrowRight: [0.2, 0], ArrowUp: [0, 0.2], ArrowDown: [0, -0.2] }[e.key];
      if (!k) return; e.preventDefault(); s.lon += k[0]; s.lat += k[1]; state.message = null; draw();
      const el = gSats.selectAll('.gp-sat').filter(d => d === s).node(); if (el) el.focus();
    });
  }

  /* ------------------------------------------------------------ loupe (zoom around the computed point) */
  const loupe = $('[data-loupe]'), lsvg = d3.select('[data-loupe-svg]'), lhead = $('[data-loupe-head]');
  function drawLoupe(m, fix, truth) {
    const show = state.n === 3 && state.clkUs > 0 && fix && !(ctl && ctl.mode === '3d');
    loupe.hidden = !show; if (!show) return;
    const bias = P.clockErrorToDistanceKm(state.clkUs * 1e-6);
    const half = Math.max(0.6, bias * 2.2, G.dist(fix, truth) * 1.6); // km
    const k = 100 / half, C = fix;
    const X = p => 100 + (p.x - C.x) * k, Y = p => 100 + (p.y - C.y) * k;
    lsvg.selectAll('*').remove();
    lsvg.append('defs').append('clipPath').attr('id', 'gp-lclip').append('rect').attr('width', 200).attr('height', 200);
    const g = lsvg.append('g').attr('clip-path', 'url(#gp-lclip)');
    g.append('rect').attr('width', 200).attr('height', 200).attr('fill', COL.night);
    for (const c of m) {
      const trueR = G.dist(c, truth);
      g.append('circle').attr('cx', X(c)).attr('cy', Y(c)).attr('r', trueR * k).attr('fill', 'none').attr('stroke', c.s.color).attr('stroke-opacity', .45).attr('stroke-dasharray', '3 4').attr('stroke-width', 1.2);
      g.append('circle').attr('cx', X(c)).attr('cy', Y(c)).attr('r', c.d * k).attr('fill', 'none').attr('stroke', c.s.color).attr('stroke-width', 2.2);
    }
    if (state.found) g.append('circle').attr('cx', X(truth)).attr('cy', Y(truth)).attr('r', 5).attr('class', 'gp-truth');
    cross(g, X(fix), Y(fix), COL.mine, 6);
    // scale bar
    const nice = [0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500].find(v => v * k > 40) || 500;
    g.append('line').attr('x1', 12).attr('x2', 12 + nice * k).attr('y1', 186).attr('y2', 186).attr('stroke', COL.text).attr('stroke-width', 1.5);
    g.append('text').attr('x', 12).attr('y', 178).attr('class', 'gp-lbl').attr('font-size', 11).text(nice < 1 ? `${f0(nice * 1000)} m` : `${f0(nice)} km`);
    lhead.textContent = `Loupe : ${half * 2 < 1 ? f0(half * 2000) + ' m' : f1(half * 2) + ' km'} de large`;
  }


  /* ------------------------------------------------------------ globe (3D) */
  const RE = P.C.R_EARTH, GPS_R = RE + 20200, D2R = Math.PI / 180;
  let G3 = null, s3 = null, loading = null, broken = false;
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const len3 = a => Math.hypot(a[0], a[1], a[2]), mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k], unit3 = a => mul(a, 1 / len3(a));
  const cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  function loadGlobe() {
    if (loading) return loading;
    const base = ME && ME.src ? ME.src.replace(/gps\.js.*$/, '') : '../assets/js/sims/';
    loading = (window.GLSimScene ? Promise.resolve() : new Promise((res, rej) => {
      const sc = document.createElement('script'); sc.src = base + 'orbite-scene.js'; sc.async = false;
      sc.onload = res; sc.onerror = () => rej(new Error('orbite-scene.js'));
      document.head.appendChild(sc);
    })).then(() => { G3 = window.GLSimScene; if (!G3.supported()) throw new Error('no WebGL'); return G3.load(); });
    return loading;
  }
  // 6 planes (RAAN every 60°), 4 satellites each (90° apart, planes shifted by 15°): deterministic, schematic
  let CONST = null;
  function constellation() {
    if (CONST) return CONST;
    CONST = [];
    for (let k = 0; k < 6; k++) for (let j = 0; j < 4; j++) CONST.push({ id: `g${k}${j}`, pos: G3.orbitPoint(GPS_R, (j * 90 + k * 15 + 20) * D2R, 55, k * 60) });
    return CONST;
  }
  const phoneKm = () => { const t = TOWNS[state.town]; return G3.geo(t[2], t[1], 0); };
  /** The listened satellites: the highest one, then those that spread best across the sky of the phone (elevation > 10°). */
  function listened(Pp) {
    const up = unit3(Pp);
    const seen = constellation().map(c => { const d = sub(c.pos, Pp); return { c, el: Math.asin(dot3(d, up) / len3(d)) / D2R, dir: unit3(d) }; }).filter(x => x.el > 10);
    seen.sort((a, b) => b.el - a.el);
    const pick = seen.length ? [seen[0]] : [];
    while (pick.length < 3 && pick.length < seen.length) {
      let best = null, bs = -1;
      for (const x of seen) { if (pick.includes(x)) continue; const sc = Math.min(...pick.map(p => Math.acos(Math.max(-1, Math.min(1, dot3(x.dir, p.dir)))))); if (sc > bs) { bs = sc; best = x; } }
      pick.push(best);
    }
    return pick.map(x => x.c);
  }
  /** Circle where the sphere (centre S, radius d) cuts the sphere of radius rr, lifted by liftKm; null if they miss. */
  function groundCircle(S, d, rr, liftKm) {
    const s = len3(S), n = mul(S, 1 / s), a = (rr * rr + s * s - d * d) / (2 * s);
    if (Math.abs(a) >= rr) return null;
    const rho = Math.sqrt(rr * rr - a * a), c = mul(n, a);
    const e1 = unit3(cross3(n, Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])), e2 = cross3(n, e1), out = [], k = (rr + liftKm) / rr;
    for (let i = 0; i <= 180; i++) { const t = i / 180 * Math.PI * 2; out.push(mul([0, 1, 2].map(q => c[q] + rho * (Math.cos(t) * e1[q] + Math.sin(t) * e2[q])), k)); }
    return out;
  }
  function build3d() {
    if (s3) return s3;
    const host = $('[data-3d]'), b = host.getBoundingClientRect(), asp = b.width / Math.max(1, b.height);
    s3 = G3.create(host, { label: 'La Terre en relief et une constellation GPS schématique de 24 satellites. Autour de chaque satellite écouté, une sphère dont le rayon est sa distance au téléphone ; elle coupe le sol selon un cercle. Les cercles se croisent là où se trouve le téléphone.',
      dist: 72 / Math.max(0.5, Math.min(1, asp * 1.1)), lat: 30, lon: -42, minDist: 12, maxDist: 240, sun: unit3(G3.geo(20, -38, 0)) });
    if (!s3) return null;
    const c = S.colors();
    for (let k = 0; k < 6; k++) s3.ring('plane' + k, GPS_R, { incDeg: 55, raanDeg: k * 60, color: c.text2, opacity: 0.22, width: 1.2, shadow: false });
    constellation().forEach(g => { s3.dot(g.id, { color: c.text2, size: 280, glow: false }); s3.place(g.id, g.pos); });
    return s3;
  }
  function update3d() {
    if (!s3) return;
    const c = S.colors(), Pp = phoneKm(), up = unit3(Pp), bias = P.clockErrorToDistanceKm(state.clkUs * 1e-6);
    const pick = listened(Pp).slice(0, state.n);
    constellation().forEach(g => s3.show(g.id, !pick.includes(g)));
    for (let i = 0; i < 3; i++) { ['sat', 'sph', 'gc', 'ray'].forEach(k => s3.remove(k + i)); s3.unlabel('sat' + i); }
    pick.forEach((g, i) => {
      const sv = SATS[i], d = len3(sub(g.pos, Pp)) + bias;
      s3.sat('sat' + i, { color: sv.color, size: 900 }); s3.place('sat' + i, g.pos);
      s3.sphere('sph' + i, d, g.pos, { shell: true, color: sv.color, opacity: 0.2 });
      const gc = groundCircle(g.pos, d, RE, 25);
      if (gc) s3.path('gc' + i, gc, { color: sv.color, width: 2.6, opacity: 1, shadow: false });
      s3.path('ray' + i, [g.pos, mul(up, RE + 25)], { color: sv.color, dashed: true, width: 1.2, opacity: 0.55, shadow: false });
      // labels of the satellites on the right half go to their left, so they never leave a narrow frame
      const T = s3.THREE, q = new T.Vector3(g.pos[0] / 1000, g.pos[1] / 1000, g.pos[2] / 1000); s3.camera.updateMatrixWorld(); q.project(s3.camera);
      const l = s3.label('sat' + i, `${sv.id} · ${f0(d)} km`, { km: g.pos }); l.el.style.borderColor = sv.color;
      if (q.x > 0.15) { l.dx = -(l.el.offsetWidth || 112) - 12; }
    });
    s3.remove('phone'); s3.unlabel('phone');
    if (state.found) { const at = mul(up, RE + 30); s3.dot('phone', { color: c.ok, size: 70 }); s3.place('phone', at); const l = s3.label('phone', TOWNS[state.town][0], { km: at }); l.el.style.borderColor = c.ok; }
    s3.render();
  }
  function setView(m) {
    if (note) note.textContent = m === '3d' ? NOTE_3D : NOTE_2D;
    if (legend) legend.innerHTML = m === '3d' ? LEGEND_3D : LEGEND_2D;
    if (m !== '3d') { if (s3) s3.pause(); draw(); return; }
    loupe.hidden = true;
    if (broken) { ctl.view('2d'); return; }
    loadGlobe().then(() => { if (ctl.mode !== '3d') return; if (!build3d()) throw new Error('no view'); s3.resume(); update3d(); })
      .catch(() => { broken = true; ctl.view('2d'); $('[data-live]').textContent = 'Le globe en relief n’est pas disponible sur cet appareil : voici la carte.'; });
  }

  /* ------------------------------------------------------------ controls */
  const nSegC = S.seg($('[data-n]'), v => { state.n = +v; state.guess = null; state.message = null; if (state.n !== 3) state.found = false; draw(); });
  const clk = S.range($('#clk'), $('#clk-out'), i => { const v = CLK[i]; return v === 0 ? '0<small>µs</small>' : v >= 1000 ? '1<small>ms</small>' : `${S.fmt(v, v < 1 ? 1 : 0)}<small>µs</small>`; }, i => { state.clkUs = CLK[i]; state.message = null; draw(); });
  const fix = () => (state.n === 3 ? G.fix(measures()) : null);
  ctl = S.mount({
    primary: { run() { state.town = (state.town + 1) % TOWNS.length; state.guess = null; state.found = false; state.message = null; draw(); $('[data-live]').textContent = 'Le téléphone est caché ailleurs.'; }, label: 'Cacher le téléphone ailleurs' },
    reset() { state.guess = null; state.message = null; draw(); },
    view: { set: setView },
    step(dir) { clk.set(Math.max(0, Math.min(CLK.length - 1, CLK.indexOf(state.clkUs) + dir))); },
    status: () => { if (!proj) return []; const f = fix(), err = f ? G.dist(f, truthKm()) : null; return [`${state.n} satellite${state.n > 1 ? 's' : ''}`, `horloge ${S.fmt(state.clkUs, state.clkUs < 1 ? 1 : 0)} µs`, `c·δt = ${(b => (b < 1 ? f0(b * 1000) + ' m' : f1(b) + ' km'))(P.clockErrorToDistanceKm(state.clkUs * 1e-6))}`, err != null && (state.found || state.clkUs > 0) ? `écart ${err < 1 ? f0(err * 1000) + ' m' : f1(err) + ' km'}` : '']; },
  });
  document.querySelectorAll('[data-expert-toggle]').forEach(i => i.addEventListener('change', () => draw()));
  new ResizeObserver(() => layout()).observe(svgEl);
  const prm = S.params();
  if (prm.values.n) nSegC.set(String(prm.values.n));
  if (prm.values.clk != null) { let bi = 0; CLK.forEach((v, i) => { if (Math.abs(v - prm.values.clk) < Math.abs(CLK[bi] - prm.values.clk)) bi = i; }); clk.set(bi); }
  layout();
  ctl.view(prm.values.vue || '2d');
  window.GLGpsTest = { state, guessAt, measures, truthKm, clk, ch, G, ctl, get scene3d() { return s3; } };

  /* ------------------------------------------------------------ ?demo=1 */
  if (/[?&]demo=1/.test(location.search)) {
    const nSeg = $('[data-n]');
    const steps = [
      () => nSeg.querySelector('[data-value="2"]').click(),
      () => { const m = measures(); const p = G.circleIntersections(m[0], m[1]); guessAt(p.sort((a, b) => G.dist(b, truthKm()) - G.dist(a, truthKm()))[0]); },
      () => nSeg.querySelector('[data-value="3"]').click(),
      () => guessAt(truthKm()),
      () => clk.set(CLK.indexOf(1)),
    ];
    let i = 0; const next = () => { if (i < steps.length) { steps[i++](); setTimeout(next, 1200); } };
    setTimeout(next, 400);
  }
})();
