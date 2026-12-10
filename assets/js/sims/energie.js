/* Simulation: "Soleil et batterie" — power budget of a satellite along its orbit, with the Earth's shadow.
 * Engine: GLEnergie (core/energie.js, tests/unit/energie.test.js) on top of GLPhysics. Progress id 'energie', défis unchanged.
 * Address parameters: pw (W), radio (on|off), h (km), beta (deg, expert), vue (3d|2d).
 * 3D (intégration Z6): GLSimScene (js/sims/orbite-scene.js) on the page's single WebGL context: the Earth, the Sun, the
 * cylinder of the Earth's shadow, the orbit tilted so that the Sun is beta above its plane (sunlit arc and shadow arc of
 * the length given by the engine, run.f), a generic 1U CubeSat (GLSatModel, drawn far larger than life) pointed at the
 * Earth, at the same phase as the 2D (same E.inShadow). Sun incidence on its faces: GLPower.sunVector('nadir', u, beta).
 * The 24 h battery chart stays on the 2D canvas, drawn alone on top of the 3D (transparent, no pointer events).
 * Défis are checked at beta = 0 only (their hypothesis: the longest shadow); ids and texts unchanged.
 * Real data: window.GL_BEACONS = [time, sunlit (1/0), battery V, charge current mA, altitude km] (GaindéSat-1A). */
(function () {
  'use strict';
  const P = window.GLPhysics, E = window.GLEnergie, S = window.GLSim, D = window.GLOrbScene, G = window.GLSimScene;
  const TAU = Math.PI * 2, ORBIT_SCREEN_S = 8, SPEEDS = [1, 3, 10], R2D = 180 / Math.PI;
  const reduced = () => document.documentElement.dataset.motion === 'reduced';
  const NB = String.fromCharCode(0xa0), NNBSP = new RegExp(String.fromCharCode(0x202f), 'g');
  const nb = x => x.replace(NNBSP, NB), fr = s => s.replace(/ ([:;!?])/g, NB + '$1');
  const f0 = n => nb(S.fmt(n, 0)), f1 = n => nb(S.fmt(n, 1)), f2 = n => nb(S.fmt(n, 2));
  const sg = (n, d = 2) => (n < 0 ? '−' : '+') + nb(S.fmt(Math.abs(n), d));
  const $ = s => document.querySelector(s);
  const cur = document.currentScript;
  const ASSETS = cur && /js\/sims\/energie\.js/.test(cur.src || '') ? cur.src.replace(/js\/sims\/energie\.js.*$/, '') : '../assets/';

  /* ---- 3D / plan switch and 3D host, injected here (the page's HTML predates the 3D view) */
  (function inject() {
    const bar = $('.gl-toolbar'), spacer = bar && bar.querySelector('.gl-spacer');
    if (bar && spacer && !bar.querySelector('[data-view]')) {
      const sep = document.createElement('span'); sep.className = 'gl-tool-sep';
      const seg = document.createElement('div'); seg.className = 'gl-seg ins-view'; seg.setAttribute('role', 'group'); seg.setAttribute('aria-label', 'Vue'); seg.dataset.view = '';
      seg.innerHTML = '<button type="button" data-value="3d" aria-pressed="false" data-tip="Vue en relief">3D</button><button type="button" data-value="2d" aria-pressed="false" data-tip="Vue de dessus, à plat">Plan</button>';
      bar.insertBefore(sep, spacer); bar.insertBefore(seg, spacer);
    }
    const cv0 = $('[data-energy-canvas]');
    if (cv0 && !$('[data-3d]')) { const h = document.createElement('div'); h.className = 'ins-3d'; h.dataset['3d'] = ''; cv0.parentNode.insertBefore(h, cv0); }
    // beta, expert mode only (the défis keep beta = 0)
    const calc = $('[data-expert-box]'), sec = calc && calc.closest('.gl-insp-section');
    if (sec && !$('#beta')) {
      const b = document.createElement('section'); b.className = 'gl-insp-section expert-only';
      b.innerHTML = '<h2>Angle β du Soleil</h2><div class="ins-ctrl"><div class="ins-ctrl-head"><label for="beta">Soleil au-dessus du plan de l’orbite</label><output id="beta-out" for="beta"></output></div>' +
        '<input class="range" id="beta" type="range" min="0" max="90" step="1" value="0"><div class="ins-hint"><span>0°</span><span>90°</span></div></div>' +
        '<p class="ins-note">' + fr('Défis à β = 0°, l’ombre la plus longue.') + '</p>';
      sec.parentNode.insertBefore(b, sec);
    }
  })();

  const list = [
    { id: 'eclipse', title: 'Survis aux éclipses, radio éteinte', hint: 'Sur un tour, la batterie ne doit rien perdre', points: 10 },
    { id: 'radio', title: 'Émets en continu', hint: 'Radio allumée, batterie qui ne baisse pas', points: 20 },
    { id: 'sobre', title: 'Émets en continu avec 7 W de panneaux au plus', hint: 'Et si tu changeais d’altitude ?', points: 20 },
  ];
  list.forEach(c => { c.hint = fr(c.hint); });
  const ch = S.challenges('energie', list, $('[data-challenges]'));
  $('[data-q-ecl]').textContent = f0(P.period(500) * P.eclipseFraction(500) / 60);

  const st = { panelW: 2, radio: false, h: 500, beta: 0, run: null, t: 0, playing: !reduced(), speedI: 0 };
  let ctl = null;
  let s3 = null, sat3 = null, building = false, F3 = null, lastKey = '', fitKey = '', powerReady = false;
  const socEl = $('[data-soc]'), netEl = $('[data-net]');
  const cv = $('[data-energy-canvas]');
  let fit = null, ctx = null;
  fit = S.fitCanvas(cv, () => { if (fit) draw(); });
  ctx = fit.ctx;
  const res = $('[data-result]'), big = $('[data-result-big]'), txt = $('[data-result-text]'), note = $('.ins-scene-note');
  let checkTimer = 0;
  const load = () => E.BASE_W + (st.radio ? E.RADIO_W : 0);
  const hm = s => { const m = Math.round(s / 60); return m >= 60 ? `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}` : `${m} min`; };

  function update() {
    const run = st.run = E.simulate({ h: st.h, panelW: st.panelW, loadW: load(), beta: st.beta });
    const v = E.verdict(run), o = run.orbit;
    const under = run.samples.find(s => s.soc < E.SAFE_SOC);
    big.innerHTML = `${sg(o.netWh)}<small>Wh</small>`;
    res.dataset.state = v.ok ? 'ok' : under ? 'ko' : 'warn';
    txt.textContent = fr((v.ok
      ? `par tour : les panneaux rechargent plus que ce que l'ombre a pris. Ta batterie tient.`
      : under ? `par tour : la batterie passe sous 30 % au bout de ${hm(under.t)}.`
        : `par tour : la batterie baisse à chaque tour. Elle finit la journée à ${f0(run.endSoc * 100)} %.`) + (st.beta ? ` Avec β = ${f0(st.beta)}° ; les défis se jouent à β = 0°.` : ''));
    $('[data-r-ecl]').innerHTML = `${f0(run.eclipseS / 60)}<small>min</small>`;
    $('[data-r-T]').innerHTML = `${f0(run.T / 60)}<small>min</small>`;
    $('[data-r-prod]').innerHTML = `${f2(o.producedWh)}<small>Wh</small>`;
    $('[data-r-cons]').innerHTML = `${f2(o.consumedWh)}<small>Wh</small>`;
    const r = P.C.R_EARTH + st.h;
    $('[data-expert-box]').innerHTML =
      (st.beta
        ? `<span class="k">β</span> = ${f0(st.beta)}° ; au-delà de β* = arcsin(R / r) = <span class="v">${f1(Math.asin(P.C.R_EARTH / r) * R2D)}°</span>, plus d’ombre<br><span class="k">f</span> = <span class="v">${f1(run.f * 100)} %</span> du tour dans l’ombre (ombre en cylindre)<br>`
        : `<span class="k">f</span> = arccos(√(h² + 2Rh) / r) / π = arccos(${f0(Math.sqrt(st.h * st.h + 2 * P.C.R_EARTH * st.h))} / ${f0(r)}) / π = <span class="v">${f1(run.f * 100)} %</span><br>`) +
      `<span class="k">T</span> = 2π√(r³/GM) = <span class="v">${f1(run.T / 60)} min</span> → ombre ${f1(run.eclipseS / 60)} min<br>` +
      `<span class="k">produit</span> = ${f1(st.panelW)} W × 0,64 × ${f2(o.periodH)} h × ${f2(1 - run.f)} = <span class="v">${f2(o.producedWh)} Wh</span><br>` +
      `<span class="k">consommé</span> = ${f0(load())} W × ${f2(o.periodH)} h = <span class="v">${f2(o.consumedWh)} Wh</span><br>` +
      `<span class="k">bilan</span> = <span class="v">${sg(o.netWh)} Wh</span> par tour · minimum sur 24 h : ${f0(run.minSoc * 100)} %`;
    clearTimeout(checkTimer); checkTimer = setTimeout(check, 350);
    rebuild3d();
    if (!st.playing) draw();
    if (ctl) ctl.refresh();
  }
  function check() {
    const v = E.verdict(st.run);
    if (!v.ok || st.beta !== 0) return; // the défis keep their hypothesis: the Sun in the orbit plane
    if (!st.radio) ch.complete('eclipse');
    if (st.radio) ch.complete('radio');
    if (st.radio && st.panelW <= 7) ch.complete('sobre');
  }

  const sP = S.range($('#pw'), $('#pw-out'), v => `${f1(v)}<small>W</small>`, v => { st.panelW = v; update(); });
  const sH = S.range($('#alt'), $('#alt-out'), v => `${f0(v)}<small>km</small>`, v => { st.h = v; update(); });
  const radio = S.seg($('[data-radio]'), v => { st.radio = v === 'on'; update(); });
  const sB = $('#beta') ? S.range($('#beta'), $('#beta-out'), v => `${f0(v)}<small>°</small>`, v => { st.beta = v; update(); }) : null;

  /* ===================================================================== 3D */
  // Fixed Sun, from the left of the picture, almost square to the default view: the day side, the terminator and the shadow
  // cylinder (to the right) are all in view. Orbit frame: e1 = toward the Sun projected in the plane (u = 0: noon,
  // as in GLPower and E.inShadow), e2 = direction of motion, n = normal; the Sun is beta above the plane.
  const SUN = (() => { const v = [-0.965, 0.2, -0.153], n = Math.hypot(...v); return v.map(x => x / n); })();
  const CAM = { lat: 28, lon: -105 };
  const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const norm = a => { const n = Math.hypot(...a) || 1; return a.map(x => x / n); };
  function frame3(beta) {
    const k = norm([0 - SUN[1] * SUN[0], 1 - SUN[1] * SUN[1], 0 - SUN[1] * SUN[2]]); // "up" made perpendicular to the Sun
    const b = beta / R2D, n = norm(k.map((x, i) => Math.cos(b) * x + Math.sin(b) * SUN[i]));
    const sp = dot3(SUN, n), e1 = norm(SUN.map((x, i) => x - sp * n[i])), e2 = cross(n, e1);
    return { n, e1, e2 };
  }
  const posAt = (F, rKm, u) => [0, 1, 2].map(i => rKm * (Math.cos(u) * F.e1[i] + Math.sin(u) * F.e2[i]));

  function is3d() { return Boolean(ctl && ctl.mode === '3d' && s3); }
  function loadScript(rel) {
    return new Promise((resolve, reject) => { const s = document.createElement('script'); s.src = ASSETS + rel; s.async = false; s.onload = resolve; s.onerror = reject; document.head.appendChild(s); });
  }
  function needPower() {
    if (window.GLPower) return Promise.resolve();
    return (window.GLMission ? Promise.resolve() : loadScript('js/core/mission.js')).then(() => loadScript('js/core/power.js'));
  }
  function build3d() {
    if (s3 || building) return Promise.resolve(s3);
    if (!G || !G.supported()) return Promise.resolve(null);
    building = true;
    return G.load(['sat']).then(() => {
      building = false;
      if (s3) return s3;
      const host = $('[data-3d]');
      s3 = G.create(host, { label: 'La Terre en relief éclairée par le Soleil, son ombre en cylindre, l’orbite du satellite et le satellite lui-même, très agrandi.', dist: 34, lat: CAM.lat, lon: CAM.lon, minDist: 12, maxDist: 120, sun: SUN });
      if (!s3) return null;
      s3.setEarthAngle(0.35);
      s3.shadow('shadow', { lengthKm: 26000, sun: SUN, opacity: 0.5 });
      // edge of the shadow cylinder: a faint grazing-angle rim, so the shadow reads against the night sky
      {
        const T = s3.THREE, len = 26, rr = G.RE / G.U;
        const geo = new T.CylinderGeometry(rr * 1.004, rr * 1.004, len, 96, 1, true); geo.translate(0, len / 2, 0);
        const rim = new T.Mesh(geo, new T.ShaderMaterial({
          uniforms: { axis: { value: new T.Vector3(-SUN[0], -SUN[1], -SUN[2]) }, len: { value: len } }, transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending,
          vertexShader: G.shaders.VERT,
          fragmentShader: 'uniform vec3 axis; uniform float len; varying vec3 vN; varying vec3 vW; varying vec2 vUv; void main(){ vec3 v = normalize(cameraPosition - vW); float e = pow(1.0 - abs(dot(normalize(vN), v)), 4.0); float y = dot(vW, axis) / len; float a = e * 0.32 * (1.0 - smoothstep(0.35, 1.0, y)) * smoothstep(0.0, 0.04, y); gl_FragColor = vec4(vec3(0.62, 0.70, 0.86) * a, a); }',
        }));
        rim.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), new T.Vector3(-SUN[0], -SUN[1], -SUN[2]));
        rim.renderOrder = 3;
        s3.model('shadow-rim', rim);
      }
      if (window.GLSatModel) {
        // reflections made here, before the first frame (the model would otherwise build them inside a render call)
        try { const rt = s3.own(GLSatModel.kit.environment(s3.THREE, s3.renderer, 'space')); s3.scene.environment = rt.texture; } catch (e) { /* plain lighting */ }
        sat3 = GLSatModel.create(s3.THREE, { size: '1U', antennas: 1, quality: 'high', reduced: reduced() });
        const g = new s3.THREE.Group(); g.add(sat3.group); sat3.group.scale.setScalar(1.25);
        s3.model('sat', { group: g, update: dt => sat3.update(dt), dispose: () => sat3.dispose() });
      } else s3.sat('sat', { color: S.colors().mine, size: 380 });
      s3.label('sat', '', { tone: 'mine' });
      needPower().then(() => { powerReady = Boolean(window.GLPower); lastKey = ''; draw(); }, () => {});
      lastKey = ''; fitKey = ''; rebuild3d(); draw();
      return s3;
    }, () => { building = false; return null; });
  }
  function rebuild3d() {
    if (!s3 || !st.run) return;
    const c = S.colors(), run = st.run, rKm = P.C.R_EARTH + st.h;
    F3 = frame3(st.beta);
    const arc = (p0, p1) => { const pts = [], n = Math.max(2, Math.ceil((p1 - p0) * 240)); for (let k = 0; k <= n; k++) pts.push(posAt(F3, rKm, (p0 + (p1 - p0) * k / n) * TAU)); return pts; };
    const half = run.f / 2;
    if (run.f > 0) {
      s3.path('lit', arc(0.5 + half, 1.5 - half), { color: c.sun, opacity: 0.85, width: 2.4, shadow: false });
      s3.path('dark', arc(0.5 - half, 0.5 + half), { color: c.text2, dashed: true, opacity: 0.95, width: 2.2 });
    } else { s3.path('lit', arc(0, 1), { color: c.sun, opacity: 0.85, width: 2.4, shadow: false }); s3.remove('dark'); }
    lastKey = '';
  }
  /** Camera distance and vertical offset so that the Earth fills the band above the chart and the orbit the width.
   *  Projected radius of a sphere r seen from d: r / sqrt(d² − r²) (fov 40°, GLSimScene default). */
  function fit3(L) {
    const key = [L.W, L.H, st.h, st.beta].join('|');
    if (key === fitKey) return;
    const first = !fitKey; fitKey = key;
    const narrow = L.W < 600, top = narrow ? 100 : 58, bottom = L.chartTop - 36, band = Math.max(120, bottom - top);
    const tanH = Math.tan(20 * Math.PI / 180), aspect = L.W / L.H, U = G.U || 1000;
    const rE = P.C.R_EARTH * 1.035 / U, rO = (P.C.R_EARTH + st.h) / U;
    // vertical size of the orbit ring on screen (normal n, screen up = world y made perpendicular to the view direction)
    const la = CAM.lat / R2D, lo = CAM.lon / R2D, cd = [Math.cos(la) * Math.cos(lo), Math.sin(la), -Math.cos(la) * Math.sin(lo)];
    const up = norm([0 - cd[1] * cd[0], 1 - cd[1] * cd[1], 0 - cd[1] * cd[2]]);
    const ny = F3 ? Math.abs(dot3(F3.n, up)) : 1, rV = Math.max(rE, rO * Math.sqrt(Math.max(0, 1 - ny * ny)) * 1.04);
    const dV = Math.sqrt(rV * rV + (rV * L.H / (band * tanH)) ** 2);
    const m = narrow ? 14 : 40, dW = rO * 1.06 * L.W / ((L.W - 2 * m) * tanH * aspect) + rO * 0.25;
    const dist = Math.max(dV, dW);
    s3.offset((top + bottom) / 2 - L.H / 2); // GLSimScene.offset: positive moves the picture down
    s3.fly({ dist }, first ? 0 : 500);
  }
  /** Label beside the satellite, never on it: outward from the Earth's centre on screen, else above, below or sideways,
   *  always inside the frame (label box 22 px high, its width measured once per text). */
  let labW = { text: '', w: 0 }, satR = 0;
  function placeLabel(L, pos, text, lit) {
    const T = s3.THREE, tone = lit ? 'mine' : undefined, l = s3.label('sat', text, { tone, km: pos, dx: 16, dy: -12 });
    if (labW.text !== text) { const w = l && l.el ? l.el.offsetWidth : 0; labW = { text: w ? text : '', w: w || Math.round(text.length * 6.8 + 14) }; }
    // the satellite's size on screen (bounding sphere of the model, antennas included), measured once
    const o = s3.get('sat');
    if (o && !satR) { const b = new T.Box3().setFromObject(o); if (!b.isEmpty()) satR = b.getBoundingSphere(new T.Sphere()).radius; }
    const sp = new T.Vector3(pos[0] / G.U, pos[1] / G.U, pos[2] / G.U), dCam = sp.distanceTo(s3.camera.position);
    const rPx = satR ? satR / (dCam * Math.tan(s3.camera.fov * Math.PI / 360)) * L.H / 2 : 14;
    const w = labW.w, h = 22, gap = Math.max(18, rPx * 0.8 + 8), keep = Math.max(14, rPx * 0.8), yMax = L.chartTop - 34;
    sp.project(s3.camera); const c0 = new T.Vector3(0, 0, 0).project(s3.camera);
    const px = (sp.x + 1) / 2 * L.W, py = (1 - sp.y) / 2 * L.H, cx = (c0.x + 1) / 2 * L.W, cy = (1 - c0.y) / 2 * L.H;
    let ux = px - cx, uy = py - cy; const un = Math.hypot(ux, uy) || 1; ux /= un; uy /= un;
    // candidate top-left corners: outward from the Earth, above, below, right, left
    const out = [px + ux * gap - (Math.abs(ux) < 0.35 ? w / 2 : ux < 0 ? w : 0), py + uy * gap - (Math.abs(uy) < 0.35 ? h / 2 : uy < 0 ? h : 0)];
    const cands = [out, [px - w / 2, py - gap - h], [px - w / 2, py + gap], [px + gap, py - h / 2], [px - gap - w, py - h / 2]];
    // the scene note (top left) and the battery readout (top right) stay uncovered
    const hb = s3.host ? s3.host.getBoundingClientRect() : null, avoid = [];
    if (hb) for (const e of [note, socEl && socEl.parentElement]) { if (!e) continue; const r = e.getBoundingClientRect(); if (r.width) avoid.push([r.left - hb.left - 6, r.top - hb.top - 6, r.right - hb.left + 6, r.bottom - hb.top + 6]); }
    const free = ([x, y]) => avoid.every(([a, b, c, d]) => x > c || x + w < a || y > d || y + h < b);
    const inFrame = ([x, y]) => x >= 8 && x + w <= L.W - 8 && y >= 8 && y + h <= yMax && free([x, y]);
    const clamp = ([x, y]) => [Math.min(Math.max(8, x), L.W - 8 - w), Math.min(Math.max(8, y), yMax - h)];
    const clear = ([x, y]) => x > px + keep || x + w < px - keep || y > py + keep || y + h < py - keep;
    const pick = cands.find(inFrame) || cands.map(clamp).find(c => clear(c) && free(c)) || cands.map(clamp).find(clear) || clamp(out);
    s3.label('sat', text, { tone, km: pos, dx: Math.round(pick[0] - px), dy: Math.round(pick[1] - py + 16) });
  }
  function update3d(L, p, lit) {
    if (!s3 || !F3) return;
    fit3(L);
    const rKm = P.C.R_EARTH + st.h, u = p * TAU, key = [p.toFixed(5), st.h, st.beta, st.run.f].join('|');
    if (key === lastKey) return;
    lastKey = key;
    const pos = posAt(F3, rKm, u);
    s3.place('sat', pos);
    // nadir pointing: model +Y to the zenith, +X along the track
    const o = s3.get('sat');
    if (o && sat3) {
      const T = s3.THREE, r = new T.Vector3(...pos).normalize(), t = new T.Vector3(...[0, 1, 2].map(i => -Math.sin(u) * F3.e1[i] + Math.cos(u) * F3.e2[i])).normalize();
      o.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(t, r, t.clone().cross(r)));
    }
    // sunlight on the satellite, faded over the edge of the shadow (same phase test as the engine)
    const x = ((p % 1) + 1) % 1, d = Math.abs(x - 0.5) - st.run.f / 2, k = st.run.f > 0 ? Math.max(0, Math.min(1, d / 0.008 + 0.5)) : 1;
    s3.sunLight.intensity = 3.2 * k;
    let text;
    const narrow = L.W < 600;
    if (!lit) text = narrow ? 'ombre : 0 W' : 'dans l’ombre : panneaux à 0 W';
    else if (powerReady) {
      const sv = GLPower.sunVector('nadir', u, st.beta), m = Math.max(Math.abs(sv[0]), Math.abs(sv[1]), Math.abs(sv[2]));
      text = `Soleil à ${f0(Math.acos(Math.min(1, m)) * R2D)}°${narrow ? '' : ' de la face la mieux exposée'}`;
    } else text = 'au soleil';
    placeLabel(L, pos, text, lit);
    s3.render();
  }
  function setNote() {
    if (!note) return;
    note.textContent = is3d()
      ? fr('Terre, orbite et ombre à l’échelle ; satellite agrandi. Incidence du Soleil calculée (satellite pointé vers la Terre). Un tour en 8 s.')
      : fr('Orbite à l’échelle, vue de dessus. Temps accéléré : un tour en 8 s.');
  }

  /* ===================================================================== 2D (and the chart over the 3D) */
  function layout() {
    const { w: W, h: H } = fit.size;
    // short scene (landscape phone, ≤ 420 px): the legend is hidden by sim.css, the chart keeps the lower half
    const short = H < 420, narrow = W < 600, chartTop = narrow || short ? H * 0.56 : Math.max(H * 0.64, H - 280), chartBot = H - (short ? 40 : 104);
    const top = short ? 40 : narrow ? 112 : 130, bottom = chartTop - (short ? 24 : 40); // free band for the Earth and its orbit (2 000 km = 1.31 R)
    const R = Math.max(4, Math.min(W * 0.17, (bottom - top) / 2 / 1.33)); // never negative in a very short scene (landscape phone)
    return { W, H, R, cx: W * 0.42, cy: (top + bottom) / 2, chartTop, chartBot, cl: 64, cr: W - 44 };
  }
  function draw() {
    if (!fit || !st.run) return;
    const L = layout(); if (!L.W) return;
    const { W, R, cx, cy } = L, run = st.run, c = S.colors();
    const tOrb = st.t % run.T, p = tOrb / run.T, lit = !E.inShadow(p, run.f);
    ctx.clearRect(0, 0, W, L.H);
    if (is3d()) update3d(L, p, lit);
    else {
      D.stars(ctx, W, L.H, 4);
      // Sun on the left, parallel rays, cylindrical shadow on the right
      ctx.fillStyle = c.sun; ctx.beginPath(); ctx.arc(-R * 0.35, cy, R * 0.9, 0, TAU); ctx.fill();
      ctx.strokeStyle = c.sun; ctx.globalAlpha = .22; ctx.lineWidth = 1;
      for (let k = -3; k <= 3; k++) { const y = cy + k * R * 0.42; ctx.beginPath(); ctx.moveTo(R * 0.7, y); ctx.lineTo(cx - Math.sqrt(Math.max(0, R * R - (y - cy) ** 2)) - 6, y); ctx.stroke(); }
      ctx.globalAlpha = 1;
      ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.fillRect(cx, cy - R, W - cx, 2 * R);
      ctx.fillStyle = c.text2; ctx.font = '400 12px "Plex Sans", sans-serif'; ctx.textAlign = 'right';
      ctx.fillText("ombre de la Terre", W - 24, cy + R - 12);
      const rO = R * (P.C.R_EARTH + st.h) / P.C.R_EARTH;
      // orbit: sunlit part yellow, shadow part grey
      const angOf = q => Math.PI - TAU * q; // q = 0: noon (towards the Sun)
      ctx.lineWidth = 2.4;
      const half = run.f / 2;
      ctx.strokeStyle = c.sun; ctx.globalAlpha = .55; ctx.beginPath(); ctx.arc(cx, cy, rO, -angOf(0.5 - half), -angOf(0.5 + half) + TAU, false); ctx.stroke();
      ctx.strokeStyle = c.text2; ctx.globalAlpha = .9; ctx.setLineDash([3, 5]); ctx.beginPath(); ctx.arc(cx, cy, rO, -angOf(0.5 + half), -angOf(0.5 - half), false); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1;
      D.earth(ctx, cx, cy, R, { rot: 0.3, sunAngle: Math.PI });
      const a = angOf(p), sx = cx + rO * Math.cos(a), sy = cy - rO * Math.sin(a);
      D.sat(ctx, sx, sy, 7, a + Math.PI / 2, c.mine, lit);
    }
    // battery gauge
    const i = Math.min(run.samples.length - 1, Math.round(st.t / 20)), soc = run.samples[i].soc;
    const net = (lit ? st.panelW * E.COSINE_FACTOR : 0) - load();
    const socTxt = `${f0(soc * 100)}${NB}%`, netTxt = `${lit ? 'au soleil' : 'dans l’ombre'}${NB}: ${sg(net)} W`;
    if (socEl.textContent !== socTxt) socEl.textContent = socTxt;
    if (netEl.textContent !== netTxt) netEl.textContent = netTxt;
    drawChart(L, c);
  }
  function drawChart(L, c) {
    const run = st.run, DAY = 86400, x = t => L.cl + (L.cr - L.cl) * t / DAY, y = s => L.chartBot - (L.chartBot - L.chartTop) * s;
    ctx.fillStyle = c.night2; ctx.globalAlpha = is3d() ? 0.92 : 1;
    ctx.beginPath(); ctx.roundRect(L.cl - 50, L.chartTop - 30, L.cr - L.cl + 64, L.chartBot - L.chartTop + 56, 6); ctx.fill(); ctx.globalAlpha = 1;
    // shadow bands
    ctx.fillStyle = 'rgba(167,173,184,.14)';
    if (run.f > 0) for (let k = 0; k * run.T < DAY; k++) { const t0 = (k + 0.5 - run.f / 2) * run.T, t1 = (k + 0.5 + run.f / 2) * run.T; ctx.fillRect(x(t0), L.chartTop, Math.max(1, x(Math.min(t1, DAY)) - x(t0)), L.chartBot - L.chartTop); }
    ctx.strokeStyle = c.line; ctx.lineWidth = 1;
    ctx.font = '400 12px "Plex Mono", monospace'; ctx.fillStyle = c.text2;
    for (const s of [0, 0.5, 1]) { ctx.beginPath(); ctx.moveTo(L.cl, y(s)); ctx.lineTo(L.cr, y(s)); ctx.stroke(); ctx.textAlign = 'right'; ctx.fillText(`${f0(s * 100)} %`.replace(' ', NB), L.cl - 8, y(s) + 4); }
    ctx.textAlign = 'center';
    for (let hh = 0; hh <= 24; hh += 6) ctx.fillText(`${hh} h`, x(hh * 3600), L.chartBot + 17);
    ctx.textAlign = 'left'; ctx.fillStyle = c.text; ctx.font = '500 13px "Plex Sans", sans-serif';
    ctx.fillText('Batterie sur 24 heures', L.cl, L.chartTop - 12);
    // threshold
    ctx.strokeStyle = c.ko; ctx.setLineDash([5, 5]); ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(L.cl, y(E.SAFE_SOC)); ctx.lineTo(L.cr, y(E.SAFE_SOC)); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = c.ko; ctx.textAlign = 'right'; ctx.font = '400 12px "Plex Sans", sans-serif'; ctx.fillText(`seuil de sécurité ${f0(E.SAFE_SOC * 100)}${NB}%`, L.cr, y(E.SAFE_SOC) - 6);
    // curve
    ctx.lineWidth = 2; ctx.lineJoin = 'round';
    let prevBad = null;
    ctx.beginPath();
    run.samples.forEach((s, i) => {
      const bad = s.soc < E.SAFE_SOC;
      if (i && bad !== prevBad) { ctx.lineTo(x(s.t), y(s.soc)); ctx.stroke(); ctx.beginPath(); }
      ctx.strokeStyle = bad ? c.ko : c.ok;
      if (!i || bad !== prevBad) ctx.moveTo(x(s.t), y(s.soc)); else ctx.lineTo(x(s.t), y(s.soc));
      prevBad = bad;
    });
    ctx.stroke();
    // cursor
    const i = Math.min(run.samples.length - 1, Math.round(st.t / 20)), s = run.samples[i];
    ctx.strokeStyle = c.text2; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x(s.t), L.chartTop); ctx.lineTo(x(s.t), L.chartBot); ctx.stroke();
    ctx.fillStyle = c.mine; ctx.beginPath(); ctx.arc(x(s.t), y(s.soc), 4.5, 0, TAU); ctx.fill();
  }

  // ---- animation: one orbit every ORBIT_SCREEN_S seconds, 24 h loop
  let last = 0;
  function frame(now) {
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 0; last = now;
    if (st.playing && st.run) { st.t += dt * SPEEDS[st.speedI] * st.run.T / ORBIT_SCREEN_S; if (st.t >= 86400) st.t = 0; }
    draw();
    raf = running ? requestAnimationFrame(frame) : 0;
  }
  let raf = 0, running = false;
  const startLoop = () => { if (!running) { running = true; last = 0; raf = requestAnimationFrame(frame); } };
  const stopLoop = () => { running = false; if (raf) cancelAnimationFrame(raf); raf = 0; };
  function setView(m) {
    if (m === '3d' && !(G && G.supported())) { ctl.view('2d'); return; }
    cv.style.pointerEvents = m === '3d' ? 'none' : '';
    if (m === '3d') {
      if (s3) s3.resume();
      else build3d().then(s => { if (!s && ctl.mode === '3d') ctl.view('2d'); else { setNote(); draw(); } });
    } else if (s3) s3.pause();
    setNote(); draw();
  }
  ctl = S.mount({
    play: { toggle() { st.playing = !st.playing; }, playing: () => st.playing },
    reset() { st.t = 0; draw(); },
    step(dir) { if (st.run) { st.t = Math.max(0, Math.min(86399, st.t + dir * st.run.T / 8)); draw(); } },
    speed: { values: SPEEDS, index: 0, set(i) { st.speedI = i; } },
    send: () => ({ field: 'orbit.hKm', value: Math.round(st.h), unit: 'km', label: `Altitude ${f0(st.h)} km`, why: `Dans « Soleil et batterie » : ${f0(st.run.eclipseS / 60)} min d’ombre par tour, bilan ${sg(st.run.orbit.netWh)} Wh par tour avec ${f1(st.panelW)} W de panneaux.` }),
    view: { set: setView },
    status: () => st.run ? [`panneaux ${f1(st.panelW)} W`, `radio ${st.radio ? 'allumée' : 'éteinte'}`, `h = ${f0(st.h)} km`, ...(st.beta ? [`β = ${f0(st.beta)}°`] : []), `ombre ${f0(st.run.eclipseS / 60)} min/tour`, `bilan ${sg(st.run.orbit.netWh)} Wh/tour`] : [],
  });
  const prm = S.params();
  if (prm.values.pw) sP.set(prm.values.pw);
  if (prm.values.radio) radio.set(prm.values.radio);
  if (prm.values.h) sH.set(prm.values.h);
  if (prm.values.beta != null && sB) sB.set(prm.values.beta);
  update();
  clearTimeout(checkTimer); // address parameters never complete a défi
  ctl.view(prm.values.vue || (G && G.supported() ? '3d' : '2d'));
  if (window.GLMotion) GLMotion.whenVisible($('.ins-scene'), startLoop, stopLoop); else startLoop();

  // ---- real GaindéSat-1A measurements
  (function realData() {
    const B = window.GL_BEACONS; if (!B || !B.length) return;
    const sun = B.filter(b => b[1] === 1), dark = B.filter(b => b[1] === 0);
    const mean = a => a.reduce((s, b) => s + b[2], 0) / a.length;
    const dfmt = iso => new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
    $('[data-real-intro]').textContent = `${f0(B.length)} mesures de la tension de sa batterie, entre le ${dfmt(B[0][0])} et le ${dfmt(B[B.length - 1][0])}.`;
    const darkZero = dark.every(b => b[3] === 0);
    $('[data-real-text]').innerHTML = fr(`En moyenne, <strong>${f2(mean(sun))} V</strong> au soleil et <strong>${f2(mean(dark))} V</strong> dans l'ombre.` +
      (darkZero ? ` Dans l'ombre, le courant de charge mesuré vaut 0 mA dans les ${f0(dark.length)} mesures : la batterie seule alimente le satellite, puis se recharge au soleil, comme dans la simulation.` : ''));
    const svg = $('[data-real-chart]'), V0 = 3.6, V1 = 4.1, Y = v => 170 - (v - V0) / (V1 - V0) * 150;
    let h = '';
    for (const v of [3.6, 3.8, 4.0]) h += `<line class="ax" x1="44" x2="350" y1="${Y(v)}" y2="${Y(v)}"/><text x="38" y="${Y(v) + 4}" text-anchor="end">${f1(v)} V</text>`;
    const col = (arr, xc, fill) => arr.map((b, i) => `<circle cx="${(xc + ((i * 37) % 61) - 30).toFixed(1)}" cy="${Y(b[2]).toFixed(1)}" r="3.4" fill="${fill}" fill-opacity=".6" stroke="none"/>`).join('') +
      `<line class="mean" x1="${xc - 42}" x2="${xc + 42}" y1="${Y(mean(arr))}" y2="${Y(mean(arr))}"/>`;
    const css = getComputedStyle(document.documentElement), tok = (n, d) => css.getPropertyValue(n).trim() || d;
    h += col(sun, 130, tok('--sun-ink', tok('--ink-2', '#5B5A55'))) + col(dark, 270, tok('--ink-3', '#8A8880'));
    h += `<text x="130" y="194" text-anchor="middle">Au soleil (${sun.length})</text><text x="270" y="194" text-anchor="middle">Dans l'ombre (${dark.length})</text>`;
    svg.innerHTML = h;
  })();

  window.GLEnergieTest = {
    set(w, on, hKm, beta) { sP.set(w); radio.set(on ? 'on' : 'off'); sH.set(hKm); if (beta != null && sB) sB.set(beta); },
    state: st, get scene() { return s3; }, at(t) { st.t = t; draw(); },
  };
})();
// ?demo=1 : automatic sequence for screenshots (survive, transmit, transmit with small panels higher up).
(function () {
  if (!/[?&]demo=1/.test(location.search)) return;
  const t = window.GLEnergieTest;
  [[300, 3, false, 500], [3500, 8, true, 500], [7000, 7, true, 1100]].forEach(([ms, w, on, h]) => setTimeout(() => t.set(w, on, h), ms));
})();
// ?t=<s> : freeze the clock at that time of the day (screenshots of a given phase: sunlit, in the shadow).
(function () {
  const m = /[?&]t=(\d+)/.exec(location.search); if (!m) return;
  const t = window.GLEnergieTest; t.state.playing = false; t.at(Math.min(86399, +m[1]));
})();
