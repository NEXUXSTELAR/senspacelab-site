/* Simulation « Suis GaindéSat-1A » (id: gaindesat) — v7 instrument (agent G2): follow GaindéSat-1A over your town.
 * Address parameters (bounded, never complete a challenge): ?t=AAAA-MM-JJ (2024-08-29..2026-01-21), ?ville=diass|kaolack|
 * ziguinchor|saintlouis|matam, ?view=world|west.
 * Engines: GLOrbit (orbit_sgp4.js: nearest TLE, illumination, link budget), GLTrack (gaindesat_track.js: passes, tracks, history).
 * Performance: one SGP4 call per frame for the satellite; ground track recomputed every 20 s of simulated time;
 * passes recomputed only on city / date change or when the listed passes are over; altitude history computed once, in chunks.
 */
(function () {
  'use strict';
  const O = window.GLOrbit, K = window.GLTrack, S = window.GLSim, sat = window.satellite, TLES = window.GL_TLES;
  if (!O || !K || !S || !sat || !window.d3) return;
  const D2R = Math.PI / 180;
  const T0 = O.MISSION_START, T1 = O.MISSION_END;
  const SIDEREAL_MIN = 1436.0682; // minutes, one Earth rotation relative to the stars
  const recFor = t => O.satrecFor(t).rec;
  const posAt = t => K.position(sat, recFor, t);
  const linkFn = (el, h, env) => O.linkBudget(el, h, 'fixed', env);
  const DEMO = /[?&]demo=1/.test(location.search);
  // the « Pour comprendre » and « Méthode » texts live in <template>s (peeks): their numbers are written there too
  const $ = s => document.querySelector(s) || Array.from(document.querySelectorAll('template')).map(t => t.content.querySelector(s)).find(Boolean) || null;
  const f0 = x => S.fmt(x, 0), f1 = x => S.fmt(x, 1), f2 = x => S.fmt(x, 2);
  const NB = ' '; // narrow no-break space (French typography)

  /* ---------- formatting (Dakar = UTC all year) ---------- */
  const fmtDate = new Intl.DateTimeFormat('fr-FR', { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric' });
  const fmtDay = new Intl.DateTimeFormat('fr-FR', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short' });
  const fmtHm = new Intl.DateTimeFormat('fr-FR', { timeZone: 'UTC', hour: '2-digit', minute: '2-digit' });
  const fmtHms = new Intl.DateTimeFormat('fr-FR', { timeZone: 'UTC', hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const fmtMonth = new Intl.DateTimeFormat('fr-FR', { timeZone: 'UTC', month: 'short', year: 'numeric' });
  const fmtDate1 = t => fmtDate.format(t).replace(/^1 /, '1er ');
  const hm = t => fmtHm.format(t).replace(':', ' h ');
  const dur = min => { const m = Math.floor(min), s = Math.round((min - m) * 60); return s === 60 ? `${m + 1} min` : `${m} min ${String(s).padStart(2, '0')} s`; };
  const until = ms => { const m = Math.round(ms / 60000); if (m < 60) return `${m} min`; const h = Math.floor(m / 60); return `${h} h ${String(m % 60).padStart(2, '0')}`; };
  const LIGHT = { sun: 'Au soleil', shadow: 'À l’ombre', penumbra: 'Pénombre' };

  // an address parameter never completes a challenge: challenges count from the first gesture of the user
  let armed = !/[?&](t|ville|view)=/.test(location.search);
  ['pointerdown', 'keydown'].forEach(ev => document.addEventListener(ev, () => { armed = true; }, { once: true, capture: true }));

  /* ---------- state ---------- */
  const st = {
    t: T0, playing: false, speed: 100, view: 'world', city: O.VILLAGES[0],
    passes: [], passWin: null, selPass: null, track: null, trackT: -Infinity, hist: null,
    early: null, late: null, lastSlow: 0, now: null, look: null,
  };
  let pending = null; // timer of the next pass computation
  try { const c = localStorage.getItem('senspacelab.gaindesat.city'); const v = O.VILLAGES.find(x => x.id === c); if (v) st.city = v; } catch (e) { /* */ }
  const shortName = v => v.name.replace('Toglou / ', '');

  /* ---------- challenges ---------- */
  const list = [
    { id: 'pass', title: 'Regarde-le passer au-dessus de ta ville', hint: 'Il doit monter à plus de 10° au-dessus de ton horizon', points: 10 },
    { id: 'signal', title: 'Capte son signal en pleine ville', hint: 'Le bruit radio des villes oblige à attendre qu’il monte plus haut', points: 20 },
    { id: 'fall', title: 'Mesure sa chute avant la rentrée', hint: 'Compare son altitude en août-septembre 2024 et en janvier 2026', points: 20 },
  ];
  const ch = S.challenges('gaindesat', list, $('[data-challenges]'));

  /* ---------- map ---------- */
  const VIEWS = {
    world: { w: 1000, h: 500, make: () => d3.geoEquirectangular().scale(1000 / (2 * Math.PI)).translate([500, 250]) },
    west: { w: 1000, h: 720, make: () => d3.geoEquirectangular().scale(1000 / (28 * D2R)).center([-15, 14]).translate([500, 360]) },
  };
  const svg = d3.select('[data-map-svg]');
  const mapEl = $('[data-map]'), wrapEl = $('[data-map-wrap]'), satTag = $('[data-sat-tag]');
  const countries = topojson.feature(WORLD50, WORLD50.objects.countries).features;
  const SN = countries.find(f => f.id === '686');
  const borders = topojson.mesh(WORLD50, WORLD50.objects.countries, (a, b) => a !== b);
  let proj, path, V;
  const L = {};
  const baseCv = document.querySelector('[data-map-base]'), baseCtx = baseCv.getContext('2d');
  ['night', 'term', 'foot', 'footLine', 'past', 'future', 'cities', 'sat'].forEach(k => { L[k] = svg.append('g').attr('class', 'gs-' + k); });

  function setView(name) {
    st.view = name; V = VIEWS[name];
    proj = V.make().clipExtent([[0, 0], [V.w, V.h]]);
    path = d3.geoPath(proj);
    svg.attr('viewBox', `0 0 ${V.w} ${V.h}`).attr('preserveAspectRatio', 'none');
    mapEl.style.setProperty('--ar', `${V.w} / ${V.h}`);
    mapEl.dataset.view = name;
    drawCities();
    fitMap();
    drawBase();
    st.trackT = -Infinity;
    frame(true);
  }

  function drawCities() {
    const data = st.view === 'world' ? [st.city] : O.VILLAGES;
    const g = L.cities.selectAll('g').data(data, d => d.id).join(enter => {
      const e = enter.append('g');
      e.append('circle'); e.append('text');
      return e;
    });
    const big = st.view === 'west';
    g.attr('class', d => d.id === st.city.id ? 'is-on' : '')
      .attr('transform', d => `translate(${proj([d.lon, d.lat])})`)
      .style('cursor', big ? 'pointer' : null)
      .on('click', (e, d) => pickCity(d.id));
    g.select('circle').attr('r', d => (d.id === st.city.id ? (big ? 9 : 5.5) : 6));
    const LEFT = { diass: 1, saintlouis: 1 }; // labels on the ocean side, so neighbours do not overlap
    g.select('text').attr('x', d => (big && LEFT[d.id] ? -14 : big ? 14 : 12)).attr('y', d => (big ? (d.id === 'ziguinchor' ? 22 : d.id === 'kaolack' ? 4 : 7) : 4))
      .attr('text-anchor', d => (big && LEFT[d.id] ? 'end' : 'start')).attr('class', big ? 'big' : '')
      .text(d => (big || d.id === st.city.id ? shortName(d) : ''));
  }

  // Static background (ocean, land, Senegal) drawn once per view / size on a canvas:
  // the SVG then only repaints the moving layers.
  function drawBase() {
    const r = mapEl.getBoundingClientRect(); if (!r.width || !V) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    baseCv.width = Math.round(r.width * dpr); baseCv.height = Math.round(r.height * dpr);
    const k = r.width / V.w * dpr;
    const c = baseCtx; c.setTransform(k, 0, 0, k, 0, 0); c.clearRect(0, 0, V.w, V.h);
    const gp = d3.geoPath(proj, c);
    const fill = (obj, col) => { c.beginPath(); gp(obj); c.fillStyle = col; c.fill(); };
    const stroke = (obj, col, w) => { c.beginPath(); gp(obj); c.strokeStyle = col; c.lineWidth = w / k * dpr; c.stroke(); };
    const N = S.colors ? S.colors() : { real: '#6FD3E8', line: '#2A3446' };
    fill({ type: 'Sphere' }, '#0E1522');
    stroke(d3.geoGraticule().step(st.view === 'world' ? [30, 30] : [5, 5])(), 'rgba(167,173,184,.10)', .8);
    fill({ type: 'FeatureCollection', features: countries }, '#232B3A');
    stroke(borders, 'rgba(10,13,20,.9)', .7);
    fill(SN, '#1D4752'); stroke(SN, N.real, 1.3);
  }
  let baseSize = '';
  new ResizeObserver(() => { const r = mapEl.getBoundingClientRect(); const key = r.width + 'x' + r.height; if (key !== baseSize) { baseSize = key; drawBase(); } }).observe(mapEl);

  // Keep the map box at the exact aspect ratio of the view, so HTML labels can be placed in %.
  const desk = window.matchMedia('(min-width: 1101px)');
  function fitMap() {
    if (!desk.matches) { mapEl.style.width = ''; mapEl.style.height = ''; return; }
    const r = wrapEl.getBoundingClientRect(); const ar = V.w / V.h;
    const w = Math.max(10, Math.min(r.width, r.height * ar));
    mapEl.style.width = w + 'px'; mapEl.style.height = (w / ar) + 'px';
  }
  new ResizeObserver(fitMap).observe(wrapEl);
  desk.addEventListener('change', fitMap);

  const ringLine = (center, radius) => ({ type: 'LineString', coordinates: d3.geoCircle().center(center).radius(radius).precision(2)().coordinates[0] });

  function drawDynamic(now) {
    // night hemisphere and terminator
    const ss = O.subSolar(st.t), night = K.antipode(ss);
    const nc = d3.geoCircle().center([night.lon, night.lat]).radius(90).precision(2)();
    L.night.selectAll('path').data([nc]).join('path').attr('d', path);
    L.term.selectAll('path').data([ringLine([night.lon, night.lat], 90)]).join('path').attr('d', path);
    // ground track: 50 min back, 95 min ahead
    if (Math.abs(st.t - st.trackT) > 20000 || !st.track) {
      st.trackT = st.t;
      st.track = {
        past: K.groundTrack(posAt, st.t - 50 * 60000, st.t, 30),
        future: K.groundTrack(posAt, st.t, Math.min(T1 + 3600000, st.t + 95 * 60000), 30),
      };
    }
    const now2 = now;
    // keep the drawn track attached to the current position
    const past = st.track.past.map(s => s.slice());
    const fut = st.track.future.map(s => s.slice());
    if (now2) {
      if (past.length) past[past.length - 1].push([now2.lon, now2.lat]);
      if (fut.length) fut[0].unshift([now2.lon, now2.lat]);
    }
    L.past.selectAll('path').data([{ type: 'MultiLineString', coordinates: past }]).join('path').attr('d', path);
    L.future.selectAll('path').data([{ type: 'MultiLineString', coordinates: fut }]).join('path').attr('d', path);
    if (!now) {
      L.foot.selectAll('path').remove(); L.footLine.selectAll('path').remove(); L.sat.selectAll('*').remove(); satTag.hidden = true; return;
    }
    const rad = O.footprint(now.alt, 10);
    L.foot.selectAll('path').data([d3.geoCircle().center([now.lon, now.lat]).radius(rad).precision(2)()]).join('path').attr('d', path);
    L.footLine.selectAll('path').data([ringLine([now.lon, now.lat], rad)]).join('path').attr('d', path);
    const p = proj([now.lon, now.lat]);
    const inside = p && p[0] >= 0 && p[0] <= V.w && p[1] >= 0 && p[1] <= V.h;
    const g = L.sat.selectAll('g').data(inside ? [p] : []).join(e => { const x = e.append('g'); x.append('circle').attr('class', 'ring'); x.append('circle').attr('class', 'dot'); return x; });
    g.attr('transform', d => `translate(${d})`);
    g.select('.ring').attr('r', st.view === 'west' ? 13 : 9);
    g.select('.dot').attr('r', st.view === 'west' ? 6 : 4.5);
    satTag.hidden = !inside;
    if (inside) {
      satTag.style.left = (p[0] / V.w * 100) + '%';
      satTag.style.top = (p[1] / V.h * 100) + '%';
      const cp = proj([st.city.lon, st.city.lat]);
      satTag.classList.toggle('left', p[0] / V.w > .8 || (p[0] / V.w > .2 && cp && p[0] < cp[0] && Math.abs(p[1] - cp[1]) < V.h * .15));
      satTag.textContent = `GaindéSat-1A · ${f0(now.alt)}${NB}km`;
    }
  }

  /* ---------- time controls ---------- */
  const dayInput = $('[data-day]'), dateOut = $('[data-date]');
  let ctl = null;
  function setT(t, opts) {
    st.t = Math.max(T0, Math.min(T1, t));
    dayInput.value = (st.t - T0) / (T1 - T0);
    dayInput.style.setProperty('--p', ((st.t - T0) / (T1 - T0) * 100) + '%');
    if (!opts || !opts.keepPasses) schedulePasses();
    frame(true);
  }
  dayInput.addEventListener('input', () => { setT(T0 + (+dayInput.value) * (T1 - T0)); });
  function setPlaying(on) {
    st.playing = on && st.t < T1;
    if (ctl) ctl.refresh();
    if (st.playing) { lastTs = null; requestAnimationFrame(loop); }
  }
  const SPEEDS = [10, 100, 1000];
  const speedSeg = S.seg($('[data-gs-speed]'), v => { st.speed = +v; if (ctl) ctl.refresh(); });

  let lastTs = null;
  function loop(ts) {
    if (!st.playing) return;
    if (lastTs !== null) {
      const dt = Math.min(100, ts - lastTs) * st.speed;
      st.t = Math.min(T1, st.t + dt);
      dayInput.value = (st.t - T0) / (T1 - T0);
      dayInput.style.setProperty('--p', ((st.t - T0) / (T1 - T0) * 100) + '%');
      if (st.t >= T1) setPlaying(false);
      // listed passes are over: look further ahead
      const ahead = st.passes.filter(p => p.los > st.t);
      const more = st.passWin && st.passWin[1] < T1;
      if (!pending && (!st.passWin || (more && (st.t > st.passWin[1] - 24 * 3600000 || ahead.length < 2)))) schedulePasses(0);
      frame(false);
    }
    lastTs = ts;
    requestAnimationFrame(loop);
  }

  /* ---------- city ---------- */
  const citiesEl = $('[data-cities]');
  citiesEl.innerHTML = O.VILLAGES.map(v => `<button type="button" data-value="${v.id}" aria-pressed="${v.id === st.city.id}">${shortName(v)}<small>${v.region === shortName(v) ? '' : v.region}</small></button>`).join('');
  const citySeg = S.seg(citiesEl, id => pickCity(id, true));
  function pickCity(id, fromSeg) {
    const v = O.VILLAGES.find(x => x.id === id); if (!v) return;
    if (!fromSeg) { citySeg.set(id); return; }
    const changed = v !== st.city || !st.passWin;
    st.city = v;
    try { localStorage.setItem('senspacelab.gaindesat.city', id); } catch (e) { /* */ }
    $('[data-pass-city]').textContent = shortName(v);
    $('[data-r-el-k]').textContent = `Vu de ${shortName(v)}`;
    if (V) drawCities();
    if (changed) { st.selPass = null; schedulePasses(0); }
  }

  /* ---------- passes ---------- */
  function schedulePasses(delay) {
    clearTimeout(pending);
    pending = setTimeout(() => { pending = null; computePasses(); }, delay === undefined ? 150 : delay);
  }
  function computePasses() {
    const a = Math.max(T0, st.t - 20 * 60000), b = Math.min(T1, st.t + 48 * 3600000);
    st.passWin = [a, b];
    st.passes = b > a ? K.findPasses(sat, recFor, st.city, a, b) : [];
    st.passes.forEach(p => { p.signal = K.passSignal(p, linkFn); });
    if (st.selPass && !st.passes.some(p => Math.abs(p.tMax - st.selPass.tMax) < 60000)) st.selPass = null;
    else if (st.selPass) st.selPass = st.passes.find(p => Math.abs(p.tMax - st.selPass.tMax) < 60000);
    renderPasses(); drawSky();
  }
  const passesEl = $('[data-passes]');
  function sigText(p) {
    if (p.signal.city.ok) return `<span class="sig ok">Signal reçu, même en ville (${f0(p.signal.city.minutes)}${NB}min)</span>`;
    if (p.signal.res.ok) return `<span class="sig mid">Signal reçu au calme (${f0(p.signal.res.minutes)}${NB}min), pas en ville</span>`;
    return '<span class="sig no">Trop bas&nbsp;: signal trop faible</span>';
  }
  function renderPasses() {
    const ahead = st.passes.filter(p => p.los > st.t).slice(0, 4);
    if (!ahead.length) {
      passesEl.innerHTML = `<li class="gs-empty">${st.t >= T1 - 3600000 ? 'Fin des données&nbsp;: GaindéSat-1A est rentré dans l’atmosphère le 21 janvier 2026.' : 'Aucun passage au-dessus de 10° dans les 48 heures qui suivent.'}</li>`;
      return;
    }
    passesEl.innerHTML = ahead.map(p => {
      const live = p.aos <= st.t && st.t <= p.los;
      const sel = st.selPass && p.tMax === st.selPass.tMax;
      return `<li><button type="button" class="gs-pass${live ? ' live' : ''}${sel ? ' sel' : ''}" data-tmax="${p.tMax}">
        <span class="when"><b>${fmtDay.format(p.aos)}</b> ${hm(p.aos)} → ${hm(p.los)}${live ? ' <em>en cours</em>' : ''}</span>
        <span class="el"><b>${f0(p.maxEl)}°</b><small>élévation max</small></span>
        <span class="meta">Durée ${dur(p.duration)} · du ${O.cardinal(p.aosAz)} vers le ${O.cardinal(p.losAz)}</span>
        ${sigText(p)}
      </button></li>`;
    }).join('');
  }
  passesEl.addEventListener('click', e => {
    const b = e.target.closest('[data-tmax]'); if (!b) return;
    const p = st.passes.find(x => x.tMax === +b.dataset.tmax); if (!p) return;
    st.selPass = p;
    setT(p.aos - 30000, { keepPasses: true });
    renderPasses(); drawSky();
    speedSeg.set('10'); setPlaying(true);
  });

  /* ---------- sky plot (view from the town) ---------- */
  const sky = d3.select('[data-sky]');
  sky.append('g').attr('class', 'sky-grid').selectAll('circle').data([0, 30, 60]).join('circle').attr('r', e => (90 - e) / 90 * 100);
  sky.select('.sky-grid').selectAll('text').data([['N', 0, -103], ['E', 104, 4], ['S', 0, 112], ['O', -104, 4]]).join('text').attr('x', d => d[1]).attr('y', d => d[2]).text(d => d[0]);
  const skyTrack = sky.append('path').attr('class', 'sky-track');
  const skySig = sky.append('path').attr('class', 'sky-sig');
  const skyDot = sky.append('circle').attr('class', 'sky-dot').attr('r', 6);
  const skyXY = (el, az) => { const r = (90 - Math.max(0, el)) / 90 * 100; return [r * Math.sin(az * D2R), -r * Math.cos(az * D2R)]; };
  function skyPass() {
    const live = st.passes.find(p => p.aos <= st.t && st.t <= p.los);
    return live || st.selPass || st.passes.find(p => p.los > st.t) || null;
  }
  function drawSky() {
    const p = skyPass(); const txt = $('[data-sky-text]');
    if (!p) { skyTrack.attr('d', null); skySig.attr('d', null); skyDot.attr('display', 'none'); txt.textContent = 'Aucun passage à montrer.'; return; }
    const line = d3.line();
    skyTrack.attr('d', line(p.track.map(q => skyXY(q.el, q.az))));
    skySig.attr('d', line(p.track.filter(q => linkFn(q.el, q.alt, 'res').margin >= 0).map(q => skyXY(q.el, q.az))));
    txt.innerHTML = `Passage du ${fmtDay.format(p.aos)}, au plus haut à ${hm(p.tMax)}&nbsp;: en vert, la partie où le signal passe au calme. Le cercle extérieur est l’horizon, le centre est au-dessus de ta tête.`;
  }
  function skyNow(look) {
    const p = skyPass();
    if (p && look && look.el > 0 && st.t >= p.aos && st.t <= p.los) { const [x, y] = skyXY(look.el, look.az); skyDot.attr('display', null).attr('cx', x).attr('cy', y); }
    else skyDot.attr('display', 'none');
  }

  /* ---------- altitude history chart ---------- */
  const chart = d3.select('[data-chart]');
  const CW = 380, CH = 170, CM = { l: 52, r: 10, t: 12, b: 26 };
  const cx = d3.scaleUtc().domain([T0, T1]).range([CM.l, CW - CM.r]);
  let cy = null;
  const cCursor = chart.append('line').attr('class', 'c-cursor');
  const cDot = chart.append('circle').attr('class', 'c-dot').attr('r', 4.5);
  function buildHistory() {
    const out = []; let i = 0;
    chart.append('text').attr('class', 'c-wait').attr('x', CW / 2).attr('y', CH / 2).attr('text-anchor', 'middle').text('Calcul des 280 orbites…');
    const step = () => {
      const end = Math.min(TLES.length, i + 40);
      out.push(...K.altitudeHistory(TLES.slice(i, end), posAt, 12));
      i = end;
      if (i < TLES.length) setTimeout(step, 0);
      else { st.hist = out; drawChart(); updateLearn(); slow(true); }
    };
    setTimeout(step, 30);
  }
  function drawChart() {
    const H = st.hist; chart.select('.c-wait').remove();
    const lo = Math.floor(d3.min(H, d => d.v) / 100) * 100, hi = Math.ceil(d3.max(H, d => d.v) / 100) * 100;
    cy = d3.scaleLinear().domain([lo, hi]).range([CH - CM.b, CM.t]);
    const ax = chart.insert('g', ':first-child').attr('class', 'c-axes');
    ax.selectAll('.gy').data(cy.ticks(4)).join('g').attr('class', 'gy').each(function (v) {
      const g = d3.select(this);
      g.append('line').attr('x1', CM.l).attr('x2', CW - CM.r).attr('y1', cy(v)).attr('y2', cy(v));
      g.append('text').attr('x', CM.l - 6).attr('y', cy(v) + 4).attr('text-anchor', 'end').text(f0(v) + (v === hi ? ' km' : ''));
    });
    const ticks = [Date.UTC(2024, 8, 1), Date.UTC(2025, 0, 1), Date.UTC(2025, 4, 1), Date.UTC(2025, 8, 1), Date.UTC(2026, 0, 1)];
    ax.selectAll('.gx').data(ticks).join('text').attr('class', 'gx').attr('x', d => cx(d)).attr('y', CH - 6).attr('text-anchor', (d, i) => (i === ticks.length - 1 ? 'end' : 'middle')).text(d => fmtMonth.format(d).replace('.', ''));
    chart.insert('path', '.c-cursor').attr('class', 'c-line').attr('d', d3.line().x(d => cx(d.t)).y(d => cy(d.v))(H));
    chart.insert('g', '.c-cursor').attr('class', 'c-marks');
    chart.append('rect').attr('class', 'c-hit').attr('x', CM.l).attr('y', 0).attr('width', CW - CM.l - CM.r).attr('height', CH)
      .on('click', e => { const [x] = d3.pointer(e); setPlaying(false); setT(+cx.invert(x)); });
  }
  function chartCursor(alt) {
    if (!cy) return;
    const x = cx(st.t);
    cCursor.attr('x1', x).attr('x2', x).attr('y1', CM.t).attr('y2', CH - CM.b);
    if (alt !== null) cDot.attr('cx', x).attr('cy', cy(alt)).attr('display', null); else cDot.attr('display', 'none');
    const marks = [st.early, st.late].filter(Boolean);
    chart.select('.c-marks').selectAll('circle').data(marks).join('circle').attr('r', 5).attr('cx', d => cx(d.t)).attr('cy', d => cy(d.v));
  }

  /* ---------- expert box, learn texts ---------- */
  const expBox = $('[data-expert-box]');
  let expIdx = -1;
  function renderExpert() {
    const { tle, index } = O.satrecFor(st.t);
    const e = K.parseTle(tle.l1, tle.l2);
    const age = (st.t - Date.parse(tle.epoch)) / 86400000;
    const nb = TLES[index + 1] ? TLES[index + 1] : TLES[index - 1];
    const drift = index + 1 < TLES.length ? K.raanDrift(tle, nb) : K.raanDrift(nb, tle);
    const l2 = tle.l2;
    const hl = `${l2.slice(0, 8)}<span class="h1">${l2.slice(8, 16)}</span>${l2.slice(16, 26)}<span class="h2">${l2.slice(26, 33)}</span>${l2.slice(33, 52)}<span class="h3">${l2.slice(52, 63)}</span>${l2.slice(63)}`;
    const ageTxt = Math.abs(age) < 1 ? `${f1(age * 24)} h` : `${f1(age)} j`;
    expBox.innerHTML = `<div class="tle-head">TLE n° ${index + 1} sur ${TLES.length} · ${fmtDate.format(Date.parse(tle.epoch))} ${hm(Date.parse(tle.epoch))} · ${tle.src.replace(/ \(via.*\)/, '')}</div>
      <pre class="tle">${tle.l1}\n${hl}</pre>
      <span class="k">écart date affichée − TLE</span> = ${age >= 0 ? '+' : ''}${ageTxt}<br>
      <span class="k h1">inclinaison i</span> = <span class="v">${S.fmt(e.incl, 4)}°</span><br>
      <span class="k h2">excentricité e</span> = <span class="v">${S.fmt(e.ecc, 7)}</span> (orbite presque circulaire)<br>
      <span class="k h3">moyen mouvement n</span> = <span class="v">${S.fmt(e.n, 5)} tours/jour</span><br>
      <span class="k">période</span> T = 1 440 / n = <span class="v">${f2(e.period)} min</span><br>
      <span class="k">demi-grand axe</span> a = (GM·T²/4π²)<sup>1/3</sup> = <span class="v">${f1(e.a)} km</span><br>
      <span class="k">a − R équatorial</span> = <span class="v">${f1(e.hMean)} km</span> (périgée ${f1(e.hPerigee)}, apogée ${f1(e.hApogee)})<br>
      <span class="k">B*</span> (freinage) = <span class="v">${e.bstar.toExponential(3).replace('.', ',')}</span><br>
      <span class="k">rotation du plan</span> = <span class="v">${f2(drift)}°/jour</span> (Soleil&nbsp;: 360°/365,25 j = 0,99°/jour)<br>
      GM = 398 600 km³/s², R = 6 378 km. La courbe d’altitude fait la moyenne sur un tour de l’altitude SGP4 au-dessus de la Terre aplatie&nbsp;: quelques km de plus.`;
  }
  function updateLearn() {
    const e = K.parseTle(O.satrecFor(st.t).tle.l1, O.satrecFor(st.t).tle.l2);
    $('[data-learn-shift]').textContent = `à la date affichée, un tour dure ${f1(e.period)}${NB}min et la Terre tourne de ${f1(e.period / SIDEREAL_MIN * 360)}° pendant ce temps.`;
    $('[data-learn-raan]').textContent = `Calcul avec les deux premiers TLE espacés de plus d’une semaine : son plan tourne de ${f2(raanFirst)}° par jour, le Soleil de 0,99° par jour.`;
    if (st.hist) {
      const H = st.hist, a = H[0], b = H[H.length - 1];
      const m30 = K.valueAt(H, b.t - 30 * 86400000);
      $('[data-learn-fall]').textContent = `son altitude moyenne est passée de ${f0(a.v)}${NB}km (${fmtDate1(a.t)}) à ${f0(b.v)}${NB}km (${fmtDate1(b.t)}), dont ${f0(m30 - b.v)}${NB}km perdus pendant les 30 derniers jours.`;
    }
  }
  // first pair of TLE at least 7 days apart (robust drift estimate)
  const raanFirst = (() => { const a = TLES[0]; const b = TLES.find(x => Date.parse(x.epoch) - Date.parse(a.epoch) > 7 * 86400000); return K.raanDrift(a, b); })();
  $('[data-max-gap]').textContent = f1(d3.max(TLES.slice(1), (x, i) => (Date.parse(x.epoch) - Date.parse(TLES[i].epoch)) / 86400000));

  /* ---------- live readouts + challenges ---------- */
  const R = { alt: $('[data-r-alt]'), speed: $('[data-r-speed]'), light: $('[data-r-light]'), el: $('[data-r-el]') };
  const live = $('[data-live]'), liveText = $('[data-live-text]');
  const dropBox = $('[data-drop]'), dropText = $('[data-drop-text]');
  let lastDom = 0;

  function frame(force) {
    if (!V) return;
    const now = O.state(st.t);
    st.now = now;
    drawDynamic(now);
    const look = now ? O.look(now, st.city) : null;
    st.look = look;
    const ts = performance.now();
    if (!force && ts - lastDom < 90) return;
    lastDom = ts;
    dateOut.textContent = `${fmtDate.format(st.t)} · ${fmtHms.format(st.t)}`;
    if (ctl) ctl.refresh();
    if (!now) {
      R.alt.textContent = R.speed.textContent = R.light.textContent = R.el.textContent = '—';
      liveText.textContent = 'Pas de position calculable à cette date.'; live.dataset.state = '';
      return;
    }
    R.alt.innerHTML = `${f0(now.alt)}<small>km</small>`;
    R.speed.innerHTML = `${f2(now.speed)}<small>km/s</small>`;
    R.light.textContent = LIGHT[now.light];
    R.light.dataset.light = now.light;
    R.el.innerHTML = look.el > 0 ? `${f0(look.el)}<small>°</small>` : `<span class="gs-under">sous l’horizon</span>`;
    const name = shortName(st.city);
    if (look.el >= 10) {
      const res = linkFn(look.el, now.alt, 'res').margin >= 0, city = linkFn(look.el, now.alt, 'city').margin >= 0;
      live.dataset.state = city || res ? 'ok' : 'warn';
      liveText.innerHTML = `Il passe au-dessus de ${name}&nbsp;: ${f0(look.el)}° au-dessus de l’horizon, direction ${O.cardinal(look.az)}, à ${f0(look.range)}${NB}km de toi. ${city ? 'Son signal passe, même en ville.' : res ? 'Son signal passe dans un endroit calme, pas encore en ville.' : 'Encore trop bas pour capter son signal.'}`;
      if (armed) { ch.complete('pass'); if (city) ch.complete('signal'); }
    } else if (look.el > 0) {
      live.dataset.state = '';
      liveText.innerHTML = `Il est au ras de l’horizon de ${name} (${f1(look.el)}°)&nbsp;: les arbres et les bâtiments le cachent encore.`;
    } else {
      live.dataset.state = '';
      const next = st.passes.find(p => p.aos > st.t);
      liveText.innerHTML = `Il est sous l’horizon de ${name}. ${next ? `Prochain passage dans ${until(next.aos - st.t)}, à ${f0(next.maxEl)}° de hauteur au maximum.` : ''}`;
    }
    skyNow(look);
    // pass list: refresh the "en cours" marks when a pass starts or ends
    const liveKey = st.passes.filter(p => p.los > st.t).map(p => (p.aos <= st.t ? 'L' : 'F') + p.tMax).slice(0, 4).join();
    if (liveKey !== frame.key) { frame.key = liveKey; renderPasses(); drawSky(); }
    slow(force);
  }

  // slower updates: orbit-averaged altitude (24 SGP4 calls), expert box, chart cursor, challenge 3
  function slow(force) {
    const ts = performance.now();
    if (!force && ts - st.lastSlow < 300) return;
    st.lastSlow = ts;
    const { tle, index } = O.satrecFor(st.t);
    const e = K.parseTle(tle.l1, tle.l2);
    const mean = K.orbitMeanAltitude(posAt, st.t, e.period, 24);
    chartCursor(mean);
    if (index !== expIdx || force) { expIdx = index; updateLearn(); }
    renderExpert();
    if (mean !== null) {
      if (st.t < T0 + 31 * 86400000) st.early = { t: st.t, v: mean };
      if (st.t >= Date.UTC(2026, 0, 1)) st.late = { t: st.t, v: mean };
    }
    if (st.early && st.late && armed) {
      dropBox.dataset.state = 'ok';
      dropText.innerHTML = `Le ${fmtDate1(st.early.t)}&nbsp;: <b>${f0(st.early.v)}${NB}km</b> d’altitude moyenne. Le ${fmtDate1(st.late.t)}&nbsp;: <b>${f0(st.late.v)}${NB}km</b>. Il est descendu de <b>${f0(st.early.v - st.late.v)}${NB}km</b>.`;
      ch.complete('fall');
    } else if (st.early || st.late) {
      const one = st.early || st.late;
      dropBox.dataset.state = '';
      dropText.innerHTML = `Noté&nbsp;: ${f0(one.v)}${NB}km le ${fmtDate1(one.t)}. Va maintenant ${st.early ? 'en janvier 2026' : 'au début de la mission (août-septembre 2024)'}.`;
    }
  }

  /* ---------- start ---------- */
  pickCity(st.city.id);
  const viewSeg = S.seg($('[data-map-view]'), v => { if (v !== st.view || !V) setView(v); });
  const qp = S.parseParams ? S.parseParams(location.search, {
    t: { type: 'date', min: '2024-08-29', max: '2026-01-21' }, ville: { type: 'enum', values: O.VILLAGES.map(v => v.id) }, view: { type: 'enum', values: ['world', 'west'] },
  }).values : {};
  if (qp.view === 'west') viewSeg.set('west');
  if (qp.ville) pickCity(qp.ville);
  setT(qp.t ? Date.parse(qp.t + 'T12:00:00Z') : T0);
  const SENDABLE = { diass: 'thies', kaolack: 'kaolack', ziguinchor: 'ziguinchor', saintlouis: 'saintlouis', matam: 'matam' };
  if (S.mount) ctl = S.mount({
    play: { toggle: () => { if (st.t >= T1) setT(T0); setPlaying(!st.playing); }, playing: () => st.playing },
    reset: () => { setPlaying(false); st.early = st.late = null; setT(T0); },
    step: d => { setPlaying(false); setT(st.t + d * 10 * 60000, { keepPasses: false }); },
    speed: { values: SPEEDS, index: Math.max(0, SPEEDS.indexOf(st.speed)), set: i => speedSeg.set(String(SPEEDS[i])) },
    send: () => {
      const id = SENDABLE[st.city.id]; if (!id) return null;
      return { field: 'ground.stations', value: [id], label: id === 'thies' ? 'Station sol à Thiès (la plus proche de Diass)' : `Station sol à ${shortName(st.city)}`, from: 'sims/gaindesat.html', why: 'Ville choisie dans la simulation « Suis GaindéSat-1A ».' };
    },
    status: () => {
      const n = st.now, lk = st.look;
      return [fmtHms.format(st.t) + ' UTC', n ? `${f0(n.lat)}° ${f0(n.lon)}°` : null, n ? `h ${f0(n.alt)} km` : null, n ? `v ${f2(n.speed)} km/s` : null, lk ? `élévation ${f1(lk.el)}°` : null, `×${f0(st.speed)}`];
    },
  });
  if (window.GLShell) GLShell.status('end', 'rejeu SGP4 · 280 TLE publiés, pas du direct');
  buildHistory();
  window.addEventListener('resize', fitMap);

  window.GLGaindesatTest = { st, setT, setPlaying, pickCity: id => citySeg.set(id), speed: v => speedSeg.set(String(v)), selectPass: tMax => { const b = passesEl.querySelector(`[data-tmax="${tMax}"]`); if (b) b.click(); } };
})();

// demo / screenshot helper: ?demo=1 plays a short scripted sequence
(function () {
  if (!/[?&]demo=1/.test(location.search) || !window.GLGaindesatTest) return;
  const g = window.GLGaindesatTest;
  const T0 = window.GLOrbit.MISSION_START;
  g.pickCity('diass');
  setTimeout(() => g.setT(T0 + 3 * 86400000), 400);                     // early mission altitude
  setTimeout(() => g.setT(Date.UTC(2026, 0, 12, 12)), 1600);              // January 2026 altitude
  setTimeout(() => {                                                      // a high daytime pass over Diass
    g.setT(Date.parse('2025-03-09T12:00:00Z'));
    setTimeout(() => {
      const p = g.st.passes.find(x => x.maxEl > 50);
      if (p) { g.selectPass(p.tMax); g.setT(p.tMax - 110000, { keepPasses: true }); }
    }, 400);
  }, 2800);
})();
