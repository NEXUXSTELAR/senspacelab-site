/* Simulation: Newton's cannon. 2D (ui/cannon.js, altitudes x4) and 3D (GLScene, the site's common engine, with its free
 * paths and objects of scene3d/free.js ; true scale, fired east towards Bamako). core.js and scene.css are loaded on demand.
 * Physics: GLPhysics.newtonCannon (tests/unit/physics.test.js). Progress id 'canon', défis unchanged since v6. */
(function () {
  'use strict';
  const P = window.GLPhysics, S = window.GLSim, $ = s => document.querySelector(s);
  const H0 = 300;
  const vc = P.circularSpeed(H0), ve = P.escapeSpeed(H0);
  const list = [
    { id: 'bamako', title: 'Envoie le boulet jusqu’à Bamako', hint: 'Environ 1 050 km de Dakar', points: 10 },
    { id: 'orbit', title: 'Fais le tour complet de la Terre', hint: 'Le boulet doit revenir au-dessus du Sénégal', points: 20 },
    { id: 'escape', title: 'Échappe-toi de la Terre', hint: 'Plus jamais de retour…', points: 20 },
  ];
  const ch = S.challenges('canon', list, $('[data-challenges]'));
  const f2 = n => S.fmt(n, 2), f0 = n => S.fmt(n, 0);
  const res = $('[data-result]'), big = $('[data-result-big]'), txt = $('[data-result-text]'), live = $('[data-live]');
  const fireBtn = $('[data-play]');
  let last = null, ctl = null;

  /* ---- 3D: the shot plane goes through Dakar and Bamako (great circle), scale 1:1, on the common engine GLScene */
  const RE = P.C.R_EARTH;
  const ASSETS = (document.currentScript && document.currentScript.src || '').replace(/js\/sims\/canon-newton\.js.*$/, '') || '../assets/';
  const noGL = /[?&]webgl=0\b/.test(location.search);
  let sceneLoad = null;
  /** GLScene (js/ui/scene3d/core.js) and its sheet, loaded once when the page has not loaded them. */
  function needScene() {
    if (window.GLScene) return Promise.resolve();
    if (!document.querySelector('link[href*="css/scene.css"]')) { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = ASSETS + 'css/scene.css'; document.head.appendChild(l); }
    return sceneLoad || (sceneLoad = new Promise((res, rej) => { const sc = document.createElement('script'); sc.src = ASSETS + 'js/ui/scene3d/core.js'; sc.onload = res; sc.onerror = rej; document.head.appendChild(sc); }));
  }
  const geo = (lat, lon, hKm = 0) => { const r = RE + hKm, la = lat * Math.PI / 180, lo = lon * Math.PI / 180; return [r * Math.cos(la) * Math.cos(lo), r * Math.sin(la), -r * Math.cos(la) * Math.sin(lo)]; };
  const unit = a => { const n = Math.hypot(...a); return a.map(x => x / n); };
  const D = unit(geo(14.69, -17.45));
  const B0 = unit(geo(12.64, -8.0));
  const dotDB = D[0] * B0[0] + D[1] * B0[1] + D[2] * B0[2];
  const E = unit(B0.map((b, i) => b - dotDB * D[i]));
  const to3 = ([x, y]) => [x * E[0] + y * D[0], x * E[1] + y * D[1], x * E[2] + y * D[2]];
  let s3 = null;
  const COL = () => GLCannon.colors();
  function build3d() {
    if (s3 || noGL || !window.GLScene || !GLScene.supported()) return s3;
    const host = $('[data-3d]'), hostBox = host.getBoundingClientRect(); // portrait screens: the camera steps back
    host.style.position = 'absolute';   // scene.css's .gl-scene { position: relative } must not undo .ins-3d's inset: 0
    const dist = 30000 / RE / Math.max(0.45, Math.min(1, hostBox.width / Math.max(1, hostBox.height) * 1.15));
    s3 = GLScene.create(host, { label: 'La Terre en relief, le canon au Sénégal et les trajectoires des boulets, à l’échelle.', zoom: true, minDist: 9000 / RE, maxDist: 120000 / RE, view: { lat: 22, lon: -40, dist } });
    s3.setEarth({ night: false, clouds: false, textures: 'day1k', dakar: false });
    s3.setSky({ sun: [1, 0.25, 0.6] });
    const top = D.map(x => x * (RE + H0));
    s3.addObject('cannon', { kind: 'dot', color: S.colors().text, size: 70, label: 'Canon, 300 km' }); s3.place('cannon', top);
    s3.setPath('mountain', [D.map(x => x * RE), top], { color: S.colors().text2, shadow: false });
    s3.addObject('ball', { kind: 'dot', color: S.colors().mine, size: 110 }); s3.show('ball', false);
    shots3d();
    return s3;
  }
  function shots3d(cur, upTo) {
    if (!s3) return;
    const C = COL(), all = cannon.shots;
    for (let i = all.length; i < 6; i++) s3.removePath('shot' + i);
    all.forEach((s, i) => {
      const n = s === cur ? Math.max(2, upTo) : s.points.length;
      s3.setPath('shot' + i, s.points.slice(0, n).map(to3), { color: C[s.outcome], dashed: s.outcome === 'escape', opacity: s === cur || i === all.length - 1 ? 1 : 0.55, capacity: s.points.length });
    });
    if (cur) { s3.show('ball', true); s3.place('ball', to3(cur.points[Math.min(upTo, cur.points.length) - 1])); } else s3.show('ball', false);
  }

  /* ---- 2D renderer */
  const cannon = GLCannon.mount($('[data-cannon-canvas]'), {
    h0: H0, earthScale: 0.25, cy: 0.58,
    onDragSpeed: v => speed.set(v),
    onProgress: (shot, i) => { if (s3 && ctl && ctl.mode === '3d') shots3d(i < shot.points.length ? shot : null, i); },
    onShot(r, d) {
      fireBtn.disabled = false; last = r;
      res.dataset.state = r.outcome === 'crash' ? 'warn' : 'ok';
      big.innerHTML = r.outcome === 'crash' ? `${f0(r.rangeKm)}<small>km</small>` : r.outcome === 'orbit' ? 'Orbite' : 'Libéré';
      txt.textContent = d.text; live.textContent = d.text;
      if (r.outcome === 'crash' && d.place === 'Bamako') ch.complete('bamako');
      if (r.outcome === 'orbit') ch.complete('orbit');
      if (r.outcome === 'escape') ch.complete('escape');
      if (s3) shots3d();
      ctl.refresh();
    },
  });
  const speed = S.range($('#v'), $('#v-out'), v => `${f2(v)}<small>km/s</small>`, v => {
    cannon.setSpeed(v);
    $('[data-r-v]').innerHTML = `${f2(v)} <small>km/s</small>`;
    $('[data-expert-box]').innerHTML = `<span class="k">v</span> = ${f2(v)} km/s = ${f0(v * 3600)} km/h<br><span class="k">v orbitale</span> à ${H0} km = √(GM/r) = <span class="v">${f2(vc)} km/s</span><br><span class="k">v libération</span> = √(2GM/r) = <span class="v">${f2(ve)} km/s</span><br>GM = 398 600 km³/s², r = 6 378 + ${H0} km`;
    if (ctl) ctl.refresh();
  });
  $('[data-r-vc]').innerHTML = `${f2(vc)} <small>km/s</small>`;
  $('[data-r-ve]').innerHTML = `${f2(ve)} <small>km/s</small>`;

  function fire() {
    if (cannon.busy) return;
    fireBtn.disabled = true; big.textContent = '…'; txt.textContent = 'Le boulet vole…'; delete res.dataset.state;
    cannon.fire(speed.value);
  }
  const p = S.params();
  if (p.values.v) speed.set(p.values.v);
  ctl = S.mount({
    primary: { run: fire, label: 'Tirer le boulet' },
    reset() { cannon.clear(); fireBtn.disabled = false; big.textContent = '—'; txt.textContent = 'Choisis une vitesse puis tire.'; delete res.dataset.state; last = null; shots3d(); },
    step(dir) { speed.set(Math.max(1, Math.min(12, Math.round((speed.value + dir * 0.1) * 100) / 100))); },
    view: { set(m) {
      if (m === '3d' && !s3 && !noGL && !window.GLScene) { needScene().then(() => { if (ctl.mode === '3d') ctl.view(build3d() ? '3d' : '2d'); }, () => ctl.view('2d')); return; }
      if (m === '3d' && !build3d()) { ctl.view('2d'); return; } $('[data-note]').textContent = m === '3d' ? 'À l’échelle. Tire pour faire tourner la vue, molette pour zoomer.' : 'Altitudes dessinées 4 fois plus grandes pour être visibles. Tire la flèche pour régler la vitesse.'; if (m === '3d') shots3d(); else cannon.redraw(); } },
    status: () => [`v = ${f2(speed.value)} km/s`, `orbite à ${f2(vc)} km/s`, `libération à ${f2(ve)} km/s`, last ? `dernier tir : ${last.outcome === 'crash' ? 'retombé à ' + f0(last.rangeKm) + ' km' : last.outcome === 'orbit' ? 'en orbite' : 'libéré'}` : 'aucun tir'],
  });
  ctl.view(p.values.vue || (noGL ? '2d' : '3d'));
  window.GLCanonTest = { cannon, speed, fire, ctl, get scene() { return s3; } };
})();
// demo / screenshot helper: ?demo=1 fires a short sequence
(function () {
  if (!/[?&]demo=1/.test(location.search)) return;
  const seq = [6.6, 7.4, 7.9, 11.2]; let i = 0;
  const t = window.GLCanonTest;
  const next = () => { if (i < seq.length) { t.speed.set(seq[i]); t.fire(); i++; setTimeout(next, 3500); } };
  setTimeout(next, 300);
})();
