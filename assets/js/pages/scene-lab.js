/* SenSpaceLab v7 — scene-lab.js : test bench of GLScene (lot A, agent A1). Internal page, not linked from the site.
 * Address: scene-lab.html?v=terre|1a|contact|ombre|walker|fauchee&t=2025-12-04T18:30:00Z&beta=20&q=auto|low|high&rate=60&s=repos
 * The orbit of GaindéSat-1A is SGP4 on the archived TLE closest to the clock and not in the future (window.GL_TLES).
 */
(function () {
  'use strict';
  const $ = s => document.querySelector(s);
  const qs = new URLSearchParams(location.search);
  const el = $('[data-scene]');
  const fmt = ms => new Date(ms).toISOString().slice(0, 16).replace('T', ' ') + ' UTC';
  const T0 = qs.get('t') ? Date.parse(qs.get('t')) : Date.parse('2025-12-04T18:30:00Z');
  let view = qs.get('v') || 'terre', beta = qs.get('beta') != null ? +qs.get('beta') : 20;
  const rate = qs.get('rate') != null ? +qs.get('rate') : 60;
  const scene = GLScene.create(el, { quality: qs.get('q') || 'auto', label: 'La Terre, ses satellites et leurs orbites', rate, time: T0, zoom: true });
  window.__scene = scene;
  const STATIONS = [{ id: 'dakar', lat: 14.69, lon: -17.45, label: 'Station de Dakar', kind: 'yagi', minElDeg: 10 }];
  const TLES = (window.GL_TLES || []);
  const O = () => window.GLScene3D.orbit;

  /** First time after t0 when GaindéSat-1A is at least minEl above a station (10 s grid, 2 days at most). */
  function nextPass(t0, st, minEl) {
    const def = O().define({ kind: 'tle', tles: TLES });
    let best = null;
    for (let t = t0; t < t0 + 2 * 86400000; t += 10000) {
      const s = O().stateAt(def, t, 0); if (!s) continue;
      const el2 = O().elevationDeg(s.ecef, st.lat, st.lon);
      const sun = O().sunEci(t), se = O().eciToEcef([sun.x, sun.y, sun.z], O().gmst(t)), up = O().llToEcef(st.lat, st.lon, 1), day = se[0] * up[0] + se[1] * up[1] + se[2] * up[2] > 0.25;
      if (el2 >= minEl && (day || best)) { if (!best || el2 > best.el) best = { t, el: el2 }; } else if (best) break;
    }
    return best ? best.t : t0;
  }

  function clear() { ['1a', 'b', 'w', 'f'].forEach(id => scene.removeOrbit(id)); scene.setStations([]); scene.setSatellite(null); }
  function src(text) { $('[data-out="src"]').textContent = text; }
  function tleNote(ms) {
    const i = O().tleIndex(TLES, ms), t = TLES[i], age = (ms - Date.parse(t.epoch)) / 86400000;
    return 'GaindéSat-1A : TLE du ' + t.epoch.slice(0, 10) + ' (âge ' + age.toFixed(1).replace('.', ',') + ' j), position recalculée (SGP4), rejeu';
  }
  function show(v) {
    view = v; clear();
    document.querySelectorAll('[data-view]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.view === v)));
    scene.setEarth({ night: true, clouds: true, terminator: true, senegal: true });
    let t = T0;
    if (v === 'terre') {
      scene.state('repos'); scene.setTime(t);
      scene.flyTo({ lat: 16, lon: -12 }, { ms: 900 });
      src('Terre : Blue Marble et Black Marble (NASA), nuages Blue Marble ; terminateur calculé pour l’heure affichée');
    } else if (v === '1a' || v === 'contact') {
      if (!O()) return;
      if (v === 'contact') t = nextPass(T0, STATIONS[0], 25);
      scene.setTime(t);
      scene.setOrbit('1a', { kind: 'tle', tles: TLES }, { status: 'ended', label: 'GaindéSat-1A', track: true, trail: 1, shadow: false });
      scene.setSatellite('1a', { size: '1U', wings: 0, generic: true });
      if (v === 'contact') {
        scene.setStations(STATIONS); scene.state('contact');
        scene.flyTo({ lat: 12, lon: -16, dist: 2.3 }, { ms: 900 });
      } else {
        scene.state('repos');
        const s = O().stateAt(O().define({ kind: 'tle', tles: TLES }), t, 0), p = s.eci, w = s.vel;
        const n = [p[1] * w[2] - p[2] * w[1], p[2] * w[0] - p[0] * w[2], p[0] * w[1] - p[1] * w[0]], nl = Math.hypot(...n), pl = Math.hypot(...p);
        const d = [0, 1, 2].map(k => n[k] / nl * 0.6 + p[k] / pl * 0.8);
        const ll = GLScene3D.camera.toLL(O().toThree(O().eciToEcef(d, s.gmst)).map(x => x / Math.hypot(...d)));
        scene.flyTo({ lat: ll.lat, lon: ll.lon }, { ms: 900 });
      }
      src(tleNote(t));
    } else if (v === 'ombre') {
      scene.setTime(t);
      const inc = 97.4, raan = GLScene.raanForBeta(beta, inc, t);
      scene.setOrbit('b', { kind: 'circular', hKm: 500, incDeg: inc, raanDeg: raan, epoch: t }, { status: 'imagined', label: 'Orbite à 500 km, β ' + beta + '°', track: false, trail: 0, shadow: true });
      scene.state('ombre');
      const g = O().gmst(t), n = O().toThree(O().eciToEcef(O().planeNormal(raan * Math.PI / 180, inc), g)), sv = O().sunEci(t), s3 = O().toThree(O().eciToEcef([sv.x, sv.y, sv.z], g));
      const u = [n[1] * s3[2] - n[2] * s3[1], n[2] * s3[0] - n[0] * s3[2], n[0] * s3[1] - n[1] * s3[0]], ul = Math.hypot(...u), k = 40 * Math.PI / 180;
      const d = [0, 1, 2].map(i => n[i] * Math.cos(k) + u[i] / ul * Math.sin(k)), ll = GLScene3D.camera.toLL(d.map(x => x / Math.hypot(...d)));
      scene.flyTo({ lat: ll.lat, lon: ll.lon }, { ms: 900 });
      const bs = O().betaStarDeg(500);
      src('Orbite circulaire hypothétique, 500 km, 97,4° ; ombre cylindrique ; au-delà de β = ' + bs.toFixed(1).replace('.', ',') + '°, plus d’éclipse');
    } else if (v === 'walker') {
      scene.setTime(t);
      scene.setOrbit('w', { kind: 'circular', hKm: 550, incDeg: 53, raanDeg: 20, nSat: 12, walker: { planes: 3, phase: 1 }, epoch: t }, { status: 'imagined', label: 'Constellation imaginée 12/3/1', track: false });
      scene.state('repos');
      scene.flyTo({ lat: 30, lon: -15 }, { ms: 900 });
      src('Projet imaginé : Walker delta 12/3/1, 550 km, 53°');
    } else if (v === 'fauchee') {
      scene.setTime(t);
      scene.setOrbit('f', { kind: 'circular', hKm: 600, incDeg: 97.8, ltanH: 10.5, epoch: t }, { status: 'imagined', label: 'Imageur imaginé', swathKm: 120, track: true });
      scene.state('fauchee');
      scene.flyTo({ orbit: 'f' }, { ms: 900, above: 1.3 });
      src('Projet imaginé : héliosynchrone 600 km, nœud à 10 h 30, fauchée 120 km');
    }
  }
  scene.on('pick', p => { $('[data-out="pick"]').textContent = 'clic : ' + p.kind + ' ' + p.id; });
  scene.on('state', s => { document.querySelectorAll('[data-state]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.state === s.to))); });
  scene.on('frame', f => { $('[data-out="time"]').textContent = fmt(f.time); });
  scene.ready.then(() => {
    $('[data-out="kind"]').textContent = 'rendu ' + scene.kind + (el.dataset.fallback ? ' (repli : ' + el.dataset.fallback + ')' : '');
    show(view);
    if (qs.get('s')) scene.state(qs.get('s'));
    document.documentElement.dataset.sceneReady = '1';
  });
  document.querySelectorAll('[data-view]').forEach(b => b.addEventListener('click', () => show(b.dataset.view)));
  document.querySelectorAll('[data-state]').forEach(b => b.addEventListener('click', () => { scene.state(b.dataset.state); document.querySelectorAll('[data-state]').forEach(x => x.setAttribute('aria-pressed', String(x === b))); }));
  const bIn = $('[data-beta]'); bIn.value = beta; $('[data-beta-out]').textContent = beta + '°';
  bIn.addEventListener('input', () => { beta = +bIn.value; $('[data-beta-out]').textContent = beta + '°'; if (view === 'ombre') show('ombre'); });
  const qSel = $('[data-quality]'); qSel.value = qs.get('q') || 'auto'; qSel.addEventListener('change', () => scene.quality(qSel.value));
  const play = $('[data-play]');
  if (!rate) { play.textContent = 'Lire'; play.setAttribute('aria-pressed', 'false'); }
  play.addEventListener('click', () => { const on = scene.rate() > 0; scene.rate(on ? 0 : 60); play.textContent = on ? 'Lire' : 'Pause'; play.setAttribute('aria-pressed', String(!on)); });
})();
