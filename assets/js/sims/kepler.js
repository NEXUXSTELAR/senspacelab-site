/* Simulation: "Plus haut, plus lent" — altitude, speed and period of a circular orbit (Kepler III). Progress id 'kepler'.
 * Engine: GLKepler (core/kepler.js, tests/unit/kepler.test.js) on top of GLPhysics. 2D: view from the North pole, to scale;
 * 3D: GLScene, the common engine, with the free objects of scene3d/free.js (core.js and scene.css loaded on demand ;
 * the Earth turns under orbits fixed among the stars ; inclination in expert mode). Address parameters: altA, altB, inc, vue (bounded, simkit PARAMS). */
(function () {
  'use strict';
  const P = window.GLPhysics, K = window.GLKepler, S = window.GLSim, D = window.GLOrbScene;
  const TAU = Math.PI * 2, BASE = 24 * 60; // ×1 : 1 s on screen = 24 min of orbit
  const SPEEDS = [1, 4, 16, 60];
  const reduced = () => document.documentElement.dataset.motion === 'reduced';
  const f0 = n => S.fmt(n, 0), f1 = n => S.fmt(n, 1), f2 = n => S.fmt(n, 2), f3 = n => S.fmt(n, 3);
  const $ = s => document.querySelector(s);

  const list = [
    { id: 'quinze', title: 'Fais faire 15 tours par jour à A', hint: 'À 0,1 tour près, comme GaindéSat-1A', points: 10 },
    { id: 'geo', title: 'Place A en orbite géostationnaire', hint: 'Il doit rester au-dessus de Dakar', points: 20 },
    { id: 'loi', title: 'Vérifie la 3e loi de Kepler', hint: 'Mets B sur un rayon 4 fois plus grand que A et compare les périodes', points: 20 },
  ];
  const ch = S.challenges('kepler', list, $('[data-challenges]'));
  if (window.GL_TLES && window.GL_TLES.length) {
    const n = parseFloat(window.GL_TLES[0].l2.slice(52, 63)); // mean motion of the first TLE (rev/day)
    if (n > 0) $('[data-tle-revs]').textContent = f1(n);
  }
  const dur = s => { const d = K.splitDuration(s); return d.d ? `${d.d} j ${d.h} h ${String(d.m).padStart(2, '0')}` : `${d.h} h ${String(d.m).padStart(2, '0')}`; };
  const durHtml = s => { const d = K.splitDuration(s); return (d.d ? `${d.d}<small>j</small> ` : '') + `${d.h}<small>h</small> ${String(d.m).padStart(2, '0')}<small>min</small>`; };
  const altTxt = h => h < 1000 ? f0(h) : f0(Math.round(h / 10) * 10);

  const state = { hA: 567, hB: 21400, inc: 0, compare: false, angA: 0, angB: 0, rot: 0, t: 0, playing: !reduced(), speedI: 0, scale: 0, drag: false };
  let ctl = null, s3 = null;
  let fit = null, ctx = null; // déclarés avant le premier update() : en mouvement réduit, draw() part dès l'initialisation

  /* ---- controls */
  const res = $('[data-result]'), big = $('[data-result-big]'), txt = $('[data-result-text]');
  let checkTimer = 0;
  const sA = S.range($('#ha'), $('#ha-out'), u => `${altTxt(K.altitudeFromSlider(u / 2000))}<small>km</small>`, u => { state.hA = K.altitudeFromSlider(u / 2000); update(); });
  const sB = S.range($('#hb'), $('#hb-out'), u => `${altTxt(K.altitudeFromSlider(u / 2000))}<small>km</small>`, u => { state.hB = K.altitudeFromSlider(u / 2000); update(); });
  const sI = S.range($('#inc'), $('#inc-out'), v => `${f0(v)}<small>°</small>`, v => { state.inc = v; rings3d(); });
  const setAlt = (slider, h) => slider.set(Math.round(K.sliderFromAltitude(h) * 2000));
  const cmp = $('[data-compare]');
  function setCompare(on) { state.compare = on; cmp.checked = on; $('[data-b-ctrl]').hidden = !on; $('[data-legend-b]').hidden = !on; $('[data-col-b]').hidden = !on; update(); }
  cmp.addEventListener('change', () => setCompare(cmp.checked));

  function update() {
    const a = K.orbit(state.hA), b = K.orbit(state.hB), geo = K.isGeostationary(state.hA);
    big.innerHTML = durHtml(a.T);
    txt.textContent = geo ? 'Géostationnaire : A tourne en même temps que la Terre et reste au-dessus de Dakar.'
      : `Durée d’un tour de A. Il fait ${f1(a.revsPerDay)} tour${a.revsPerDay >= 2 ? 's' : ''} par jour à ${f2(a.v)} km/s.`;
    if (geo) res.dataset.state = 'ok'; else delete res.dataset.state;
    const rows = [['Altitude', o => `${altTxt(o.h)} km`], ['Rayon r', o => `${f0(o.r)} km`], ['Vitesse', o => `${f2(o.v)} km/s`], ['Période T', o => dur(o.T)], ['Tours par jour', o => f2(o.revsPerDay)]];
    $('[data-readouts]').innerHTML = rows.map(([k, fn]) => `<tr><th scope="row">${k}</th><td>${fn(a)}</td>${state.compare ? `<td>${fn(b)}</td>` : ''}</tr>`).join('');
    const ratio = $('[data-ratio]'); ratio.hidden = !state.compare;
    if (state.compare) ratio.innerHTML = `Rayon de B / rayon de A = <b>${f2(K.radiusRatio(state.hA, state.hB))}</b> · période de B / période de A = <b>${f2(K.periodRatio(state.hA, state.hB))}</b>`;
    const sci = x => { const e = Math.floor(Math.log10(x)), m = x / 10 ** e; return `${f3(m)} × 10<sup>${e}</sup>`; };
    $('[data-expert-box]').innerHTML =
      `<span class="k">T</span> = 2π√(r³/GM) = <span class="v">${f0(a.T)} s</span><br><span class="k">v</span> = √(GM/r) = <span class="v">${f3(a.v)} km/s</span><br>` +
      `<span class="k">T²/r³ (A)</span> = <span class="v">${sci(a.t2r3)} s²/km³</span><br>` + (state.compare ? `<span class="k">T²/r³ (B)</span> = <span class="v">${sci(b.t2r3)} s²/km³</span><br>` : '') +
      `<span class="k">4π²/GM</span> = ${sci(K.keplerConstant())} s²/km³<br>Jour sidéral = ${f0(P.C.SIDEREAL_DAY)} s → géostationnaire à ${f0(P.geoAltitude())} km`;
    clearTimeout(checkTimer); checkTimer = setTimeout(check, 350);
    rings3d();
    if (!state.playing) { draw(); frame3d(0); }
    if (ctl) ctl.refresh();
  }
  function check() {
    const a = K.orbit(state.hA);
    if (Math.abs(a.revsPerDay - 15) <= 0.1) ch.complete('quinze');
    if (K.isGeostationary(state.hA)) ch.complete('geo');
    if (state.compare && Math.abs(K.radiusRatio(state.hA, state.hB) - 4) <= 0.1) ch.complete('loi');
  }

  /* ---- 2D: view from the North pole */
  const cv = $('[data-kepler-canvas]');
  fit = S.fitCanvas(cv, () => draw());
  ctx = fit.ctx;
  const geom = () => {
    const { w: W, h: H } = fit.size, cx = W / 2, cy = H * 0.53;
    const rMax = Math.max(K.orbit(state.hA).r, state.compare ? K.orbit(state.hB).r : 0, P.C.R_EARTH * 1.6);
    const target = (Math.min(W, H * 1.1) * 0.38) / rMax;
    if (!state.drag) state.scale = state.scale ? state.scale + (target - state.scale) * (reduced() ? 1 : 0.12) : target;
    return { W, H, cx, cy, k: state.scale };
  };
  function draw() {
    if (!fit || !ctx || !fit.size.w || (ctl && ctl.mode === '3d')) return;
    const c = S.colors(), { W, H, cx, cy, k } = geom(), R = P.C.R_EARTH * k;
    ctx.clearRect(0, 0, W, H); D.stars(ctx, W, H, 3);
    const sats = [{ h: state.hA, ang: state.angA, c: c.mine, n: 'A' }];
    if (state.compare) sats.push({ h: state.hB, ang: state.angB, c: c.accent, n: 'B', dash: true });
    for (const s of sats) {
      const r = (P.C.R_EARTH + s.h) * k;
      ctx.strokeStyle = s.c; ctx.globalAlpha = 0.4; ctx.lineWidth = 1; ctx.setLineDash(s.dash ? [6, 5] : [2, 4]);
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
      ctx.globalAlpha = 1; ctx.lineWidth = 2; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(cx, cy, r, -s.ang, -s.ang + Math.PI / 2); ctx.stroke();
    }
    const rayMax = Math.max(...sats.map(s => (P.C.R_EARTH + s.h) * k)) + 14;
    D.earth(ctx, cx, cy, R, { rot: state.rot, dakar: true, dakarRay: rayMax });
    for (const s of sats) {
      const r = (P.C.R_EARTH + s.h) * k, x = cx + r * Math.cos(s.ang), y = cy - r * Math.sin(s.ang);
      D.sat(ctx, x, y, 5, s.ang, s.c);
      const right = x >= cx;
      D.tag(ctx, x + (right ? 16 : -16), y, `${s.n} · ${f1(K.orbit(s.h).v)} km/s`, s.c, right ? 'left' : 'right');
    }
    const bar = 10000 * k; D.scaleBar(ctx, W - 20 - bar, H - 40, bar, '10 000 km');
  }
  // drag satellite A radially: its altitude follows (the slider too)
  const satA = () => { const { cx, cy, k } = geom(), r = (P.C.R_EARTH + state.hA) * k; return [cx + r * Math.cos(state.angA), cy - r * Math.sin(state.angA), cx, cy, k]; };
  cv.addEventListener('pointerdown', e => { const b = cv.getBoundingClientRect(), [x, y] = satA(); if (Math.hypot(e.clientX - b.left - x, e.clientY - b.top - y) < (S.grabRadius ? S.grabRadius(e, 20) : 20)) { state.drag = true; cv.setPointerCapture(e.pointerId); } });
  cv.addEventListener('pointermove', e => {
    const b = cv.getBoundingClientRect(), [x, y, cx, cy, k] = satA();
    if (!state.drag) { cv.style.cursor = Math.hypot(e.clientX - b.left - x, e.clientY - b.top - y) < 20 ? 'grab' : ''; return; }
    cv.style.cursor = 'grabbing';
    const r = Math.hypot(e.clientX - b.left - cx, e.clientY - b.top - cy) / k;
    setAlt(sA, Math.max(200, Math.min(40000, r - P.C.R_EARTH)));
  });
  const endDrag = () => { if (state.drag) { state.drag = false; cv.style.cursor = ''; } };
  cv.addEventListener('pointerup', endDrag); cv.addEventListener('pointercancel', endDrag);

  /* ---- 3D */
  const lonOf = a => a; // 2D angle = longitude measured from Dakar's meridian at t = 0
  const RE3 = P.C.R_EARTH, DAKAR = { lat: 14.69, lon: -17.45 };
  const ASSETS = (document.currentScript && document.currentScript.src || '').replace(/js\/sims\/kepler\.js.*$/, '') || '../assets/';
  const noGL = /[?&]webgl=0\b/.test(location.search);
  let sceneLoad = null;
  /** GLScene (js/ui/scene3d/core.js) and its sheet, loaded once when the page has not loaded them. */
  function needScene() {
    if (window.GLScene) return Promise.resolve();
    if (!document.querySelector('link[href*="css/scene.css"]')) { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = ASSETS + 'css/scene.css'; document.head.appendChild(l); }
    return sceneLoad || (sceneLoad = new Promise((res, rej) => { const sc = document.createElement('script'); sc.src = ASSETS + 'js/ui/scene3d/core.js'; sc.onload = res; sc.onerror = rej; document.head.appendChild(sc); }));
  }
  const geo = (lat, lon, hKm = 0) => { const r = RE3 + hKm, la = lat * Math.PI / 180, lo = lon * Math.PI / 180; return [r * Math.cos(la) * Math.cos(lo), r * Math.sin(la), -r * Math.cos(la) * Math.sin(lo)]; };
  /** Point of a circular orbit: inclination about X, angle u along the orbit (same law as free.js). */
  function orbitPoint(rKm, u, incDeg) {
    const i = incDeg * Math.PI / 180, x0 = rKm * Math.cos(u), z0 = -rKm * Math.sin(u);
    return [x0, -z0 * Math.sin(i), z0 * Math.cos(i)];
  }
  const labels3 = {};
  function label3(id, text, o) { if (labels3[id] === text) return; labels3[id] = text; s3.addObject(id + ':label', Object.assign({ kind: 'label', text, frame: 'space' }, o)); }
  function build3d() {
    if (s3 || noGL || !window.GLScene || !GLScene.supported()) return s3;
    $('[data-3d]').style.position = 'absolute';   // scene.css's .gl-scene { position: relative } must not undo .ins-3d's inset: 0
    s3 = GLScene.create($('[data-3d]'), { label: 'La Terre en relief qui tourne, Dakar marqué, et les orbites des satellites A et B, à l’échelle.', zoom: true, minDist: 9000 / RE3, maxDist: 220000 / RE3, view: { lat: 28, lon: -30, dist: 70000 / RE3 } });
    s3.setEarth({ night: false, clouds: false, textures: 'day1k', dakar: false });
    s3.setSky({ sun: [0.6, 0.35, 1], spin: 0 });
    s3.addObject('A', { kind: 'sat', color: S.colors().mine, size: 420, frame: 'space' }); s3.addObject('B', { kind: 'sat', color: S.colors().accent, size: 420, frame: 'space' });
    s3.addObject('dakar', { kind: 'dot', color: S.colors().text, size: 90, label: 'Dakar', place: true }); s3.place('dakar', geo(DAKAR.lat, DAKAR.lon, 20));
    rings3d(); frame3d(0);
    return s3;
  }
  function rings3d() {
    if (!s3) return;
    const c = S.colors();
    s3.addObject('ringA', { kind: 'ring', rKm: P.C.R_EARTH + state.hA, incDeg: state.inc, color: c.mine, opacity: 0.85, frame: 'space' });
    if (state.compare) s3.addObject('ringB', { kind: 'ring', rKm: P.C.R_EARTH + state.hB, incDeg: state.inc, color: c.accent, dashed: true, opacity: 0.85, frame: 'space' }); else s3.removeObject('ringB');
    s3.show('B', state.compare); s3.show('B:label', state.compare);
    const fit3 = Math.max(P.C.R_EARTH + state.hA, state.compare ? P.C.R_EARTH + state.hB : 0);
    // the largest orbit fits the frame with a margin, whatever its shape (vertical field of the engine: 36°)
    const box = document.querySelector('[data-3d]').getBoundingClientRect(), asp = box.width > 0 && box.height > 0 ? box.width / box.height : 16 / 9;
    const half = Math.min(18 * Math.PI / 180, Math.atan(Math.tan(18 * Math.PI / 180) * asp));
    s3.flyTo({ dist: Math.max(22000, fit3 * 1.12 / Math.sin(half)) / RE3 }, { ms: 700 });
  }
  function frame3d() {
    if (!s3) return;
    const RE = P.C.R_EARTH, dl = DAKAR.lon * Math.PI / 180;
    s3.setSky({ spin: state.rot - dl });
    const pa = orbitPoint(RE + state.hA, lonOf(state.angA), state.inc), pb = orbitPoint(RE + state.hB, lonOf(state.angB), state.inc);
    s3.place('A', pa); s3.place('B', pb);
    label3('A', `A · ${f1(K.orbit(state.hA).v)} km/s`, { tone: 'mine' }); s3.place('A:label', pa);
    if (state.compare) { label3('B', `B · ${f1(K.orbit(state.hB).v)} km/s`, { tone: 'b', labelDash: 'dashed' }); s3.place('B:label', pb); s3.show('B:label', true); }
  }

  /* ---- time */
  const clock = $('[data-clock]');
  function advance(ts) {
    state.t += ts;
    state.angA += TAU * ts / P.period(state.hA); state.angB += TAU * ts / P.period(state.hB);
    state.rot += TAU * ts / P.C.SIDEREAL_DAY;
    const d = K.splitDuration(state.t);
    clock.textContent = (d.d ? `${d.d} j ` : '') + `${d.h} h ${String(d.m).padStart(2, '0')}`;
  }
  let last = 0;
  function frame(now) {
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 0; last = now;
    if (state.playing && !state.drag) advance(dt * BASE * SPEEDS[state.speedI]);
    if (ctl && ctl.mode === '3d') frame3d(); else draw();
    raf = running ? requestAnimationFrame(frame) : 0;
  }
  let raf = 0, running = false;
  const startLoop = () => { if (!running) { running = true; last = 0; raf = requestAnimationFrame(frame); } };
  const stopLoop = () => { running = false; if (raf) cancelAnimationFrame(raf); raf = 0; };
  if (window.GLMotion) GLMotion.whenVisible($('.ins-scene'), startLoop, stopLoop); else startLoop();

  ctl = S.mount({
    play: { toggle() { state.playing = !state.playing; }, playing: () => state.playing },
    reset() { state.t = 0; state.angA = state.angB = 0; state.rot = 0; clock.textContent = '0 h 00'; draw(); frame3d(); },
    step(dir) { advance(dir * 10 * 60); if (!state.playing) { draw(); frame3d(); } },
    speed: { values: SPEEDS, index: 0, set(i) { state.speedI = i; $('[data-warp]').textContent = `1 s = ${f0(24 * SPEEDS[i])} min`; } },
    send: () => ({ field: 'orbit.hKm', value: Math.round(state.hA), unit: 'km', label: `Altitude ${f0(Math.round(state.hA))} km`, why: `Réglée dans « Plus haut, plus lent » : un tour en ${dur(K.orbit(state.hA).T)}.` }),
    view: { set(m) {
      if (m === '3d' && !s3 && !noGL && !window.GLScene) { needScene().then(() => { if (ctl.mode === '3d') ctl.view(build3d() ? '3d' : '2d'); }, () => ctl.view('2d')); return; }
      if (m === '3d' && !build3d()) { ctl.view('2d'); return; } $('[data-note]').textContent = m === '3d' ? 'À l’échelle. Tire pour faire tourner la vue, molette pour zoomer.' : 'Distances à l’échelle. Tire le satellite A pour changer son altitude.'; if (m === '2d') draw(); else { rings3d(); frame3d(); } } },
    status: () => { const a = K.orbit(state.hA); return [`A : h = ${altTxt(state.hA)} km`, `v = ${f2(a.v)} km/s`, `T = ${dur(a.T)}`, `${f2(a.revsPerDay)} tours/j`, state.compare ? `B : h = ${altTxt(state.hB)} km` : '', state.inc ? `i = ${f0(state.inc)}°` : '']; },
  });

  const p = S.params();
  setAlt(sA, p.values.altA || 1467); setAlt(sB, p.values.altB || state.hB);
  if (p.values.altB) setCompare(true);
  if (p.values.inc != null) { sI.set(p.values.inc); if (!document.documentElement.classList.contains('expert')) S.setExpert(true); }
  update();
  clearTimeout(checkTimer); // address parameters never complete a défi
  ctl.view(p.values.vue || (noGL ? '2d' : '3d'));
  window.GLKeplerTest = { setA: h => setAlt(sA, h), setB: h => setAlt(sB, h), compare: setCompare, state, ctl, get scene() { return s3; } };
})();
// ?demo=1 : automatic sequence for screenshots (15 revs/day, geostationary, then the Kepler ratio).
(function () {
  if (!/[?&]demo=1/.test(location.search)) return;
  const t = window.GLKeplerTest;
  [[300, () => t.setA(1500)], [1500, () => t.setA(567)], [3500, () => t.setA(35786)], [6500, () => t.setA(567)], [7200, () => { t.compare(true); t.setB(4 * (6378.137 + 567) - 6378.137); }]].forEach(([ms, fn]) => setTimeout(fn, ms));
})();
