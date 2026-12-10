/* SenSpaceLab v7 — scene3d/core.js : GLScene, the shared 3D scene engine (lot A, agent A1).
 * Contract: docs/v7/contrats.md §8.1 (frozen). Plan: docs/11_refonte_v7.md §9.1, §9.3. three.js r158 UMD (vendor).
 *
 *   GLScene.supported()                                   -> boolean (one real getContext, kept for the renderer)
 *   const scene = GLScene.create(el, { quality: 'auto'|'low'|'high', still, label, rate, time, view, zoom, touch })
 *   scene.setEarth({ night, clouds, terminator, senegal, dakar, atmosphere, visible, textures: 'day1k'|'day2k' })
 *   scene.setTime(date | ms | clock)                     a GLReplayClock (or anything with now()) is read every frame
 *   scene.setOrbit(id, { kind: 'circular', hKm, incDeg, raanDeg | ltanH, nSat, walker, epoch } | { kind: 'tle', tles },
 *                      { status, track, trail, swathKm, shadow, label, footprint, minElDeg })
 *   scene.removeOrbit(id) ; scene.setSatellite(id, { size, wings, explode, generic }) ; scene.setStations([...])
 *   scene.state(name) ; scene.flyTo(target, { ms }) -> Promise<{ done }> ; scene.on('pick'|'state'|'ready', fn) -> off
 *   scene.quality(mode) ; scene.pause() ; scene.resume() ; scene.dispose()
 * Extensions (outside the frozen contract, safe to ignore): scene.defineState(name, params), scene.time(),
 *   scene.follow(satId | null, { dist }) (camera keeps the satellite in view), scene.rate(x), scene.info(), scene.kind ('3d'|'2d'), scene.ready (Promise), GLScene.raanForBeta(β, inc, date),
 *   GLScene.betaDeg(raan, inc, date), GLScene.info() (contexts, views, renderer.info.memory), GLScene.release().
 * Framing: with no view.dist the camera fits the whole Earth and its low orbits with a margin (refitted on resize until a
 *   zoom or a flight chooses a distance) ; the default centre leans from Dakar toward the Sun, so day or the terminator
 *   is in view. flyTo('earth') and flyTo({ orbit }) give that whole-Earth framing around the satellite ;
 *   flyTo({ orbit }, { above: 0.9 }) is the close view that follows it. A lone satellite keeps a 3-revolution trail
 *   and a dimmed marker and label when it is behind the Earth.
 * Integration Z1 (4/12/2026), also outside the frozen contract:
 *   setOrbit(…, { label: 'FLEUVE', title: 'FLEUVE, surveiller la crue du fleuve Sénégal', labelMode: 'hover'|'always', opacity })
 *     labelMode 'main' (S4): this orbit is the scene's main object, the only label always on screen (labels.js) ;
 *     label = short name on screen (never the raw id: without a label the mission's title of GL_MISSIONS is used),
 *     title = full name (tooltip, accessible name), labelMode 'hover' = shown only on hover, focus or selection ;
 *     two labels never overlap (the lower priority steps back, labels.js).
 *   scene.select(id | null, { others: 0.2 })   one orbit forward, its label shown, the other orbits at 20 %
 *   scene.satellite() -> { setWings, setExplode, setAntennas, highlight, focus, anchor, parts, sections, state, model }
 *     springs without a rebuild ; scene.setSatellite(id, o, { animate: true }) keeps the model when the size is the same
 *   scene.elevation(stationId, orbitId?) -> degrees ; scene.info().elevations { stationId: deg } ; scene.invalidate()
 *   Object view: GLScene.create(el, { mode: 'object', size: '1U'|'3U'|'6U', wings, explode, env: 'studio'|'space', pad })
 *     the generic CubeSat alone (no Earth, no stars), studio light and ACES tone mapping, on the page's single renderer ;
 *     scene.part(idOrSection | null) -> { center, radius } (the part slides out), scene.anchors(ids?) -> [{ id, x, y, front }]
 *     (hotspots, to place on 'frame'), scene.satellite() for wings, explode, highlight ; states and flyTo({ dist }) work.
 *   Rendering on demand keeps drawing while a model's spring moves (wings, antennas, explode, ground rotator).
 *
 * Rules kept here: ONE WebGLRenderer per page (several views share it: one view draws straight into the canvas, two
 * or more are drawn in turn and copied into their own 2D canvas) ; render on demand ; pause off screen and in a hidden
 * tab ; reduced motion = the image is still at the clock's instant (no own clock, no inertia, flights jump), the trail
 * and the ground track drawn in full ; dispose() frees every geometry, material and texture (renderer.info.memory
 * back to 0). Without WebGL, or when the device is too slow, fallback2d.js draws the same model with the same API.
 * three.js and the scene modules are loaded on demand (classic <script>, works over file://) unless already present.
 *
 * Satellite and station models (agent A2): window.GLSatModel (sat.js) is used when present ; otherwise a simple
 * placeholder box. A ground module may set GLScene3D.ground = { create(ctx, station) -> { object, update(st, info),
 * dispose } } ; otherwise stations are a marker, a visibility cap and a contact line (swath.js).
 */
(function () {
  'use strict';
  const NS = window.GLScene3D = window.GLScene3D || {};
  const cur = document.currentScript;
  const ASSETS = cur && /js\/ui\/scene3d\/core\.js/.test(cur.src || '') ? cur.src.replace(/js\/ui\/scene3d\/core\.js.*$/, '') : ((window.GLShell && GLShell.root) || './') + 'assets/';
  const D2R = Math.PI / 180;
  const MOD = { quality: 'quality', labels: 'labels', camera: 'camera', states: 'states', orbit: 'orbit', earth: 'earth', stars: 'stars', swath: 'swath', fallback2d: 'fallback2d', free: 'free' };
  const NEED_2D = ['quality', 'labels', 'camera', 'states', 'orbit', 'stars', 'earth', 'swath', 'fallback2d'];
  const NEED_3D = ['quality', 'labels', 'camera', 'states', 'orbit', 'earth', 'stars', 'swath'];
  const TEX_FILE = { day1k: 'data/textures-1k.js', earthDay: 'data/textures.js', night: 'data/textures-night.js', clouds: 'data/textures-clouds.js' };
  const STATUS = {
    real: ['--n-real', '#6FD3E8', 'solid', 1], ended: ['--n-real', '#6FD3E8', 'solid', 0.6], announced: ['--n-announced', '#F0B54A', 'dashed', 1],
    imagined: ['--n-imagined', '#C59BFF', 'dotted', 1], mine: ['--n-mine', '#F4917A', 'solid', 1], recon: ['--n-text-2', '#A7ADB8', 'solid', 0.9],
  };
  const DASH = { solid: [0, 0], dashed: [4, 3], dotted: [1.6, 3] };
  const STATUS_LABEL = { real: 'Réel', ended: 'Mission terminée', announced: 'Annoncé', imagined: 'Projet imaginé', mine: 'Conçue sur cet appareil', recon: 'Reconstitution' };

  const reducedNow = () => (window.GLMotion ? GLMotion.reduced() : document.documentElement.dataset.motion === 'reduced') || document.documentElement.classList.contains('static');

  /* ------------------------------------------------------------------ loading */
  const loads = {};
  function loadScript(rel) {
    if (loads[rel]) return loads[rel];
    loads[rel] = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = ASSETS + rel; s.async = false;
      s.onload = () => resolve(); s.onerror = () => { delete loads[rel]; reject(new Error('GLScene: cannot load ' + rel)); };
      document.head.appendChild(s);
    });
    return loads[rel];
  }
  const needMods = list => Promise.all(list.filter(m => !NS[m]).map(m => loadScript('js/ui/scene3d/' + MOD[m] + '.js')));
  const needThree = () => (window.THREE ? Promise.resolve() : loadScript('vendor/three.min.js'));
  const needSgp4 = () => (window.satellite ? Promise.resolve() : loadScript('vendor/satellite.min.js'));
  function needTex(key) {
    const T = window.GL_TEX || {};
    if (T[key]) return Promise.resolve(T[key]);
    if (!TEX_FILE[key]) return Promise.resolve(null);
    return loadScript(TEX_FILE[key]).then(() => (window.GL_TEX || {})[key] || null, () => null);
  }

  /* ------------------------------------------------------------------ WebGL probe and the single renderer */
  let probe = null, shared = null;
  const env = () => ({
    dpr: window.devicePixelRatio || 1, mobile: /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent || ''),
    memory: navigator.deviceMemory || 0, cores: navigator.hardwareConcurrency || 0,
    // v8: a phone (mobile browser, or a touch screen whose short side is a phone's): lighter start, 1k Earth texture
    phone: /Mobi|Android|iPhone/i.test(navigator.userAgent || '') || !!(window.matchMedia && matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) <= 600),
  });
  function supported() {
    if (probe) return !!probe.gl;
    probe = { gl: null, canvas: null };
    if (/[?&]webgl=0\b/.test(location.search)) return false;
    try {
      const c = document.createElement('canvas');
      const e = env(), weak = NS.quality ? NS.quality.weakDevice(e) : (e.mobile && e.memory && e.memory <= 3);
      const attrs = { alpha: false, antialias: !weak, depth: true, stencil: false, premultipliedAlpha: true, preserveDrawingBuffer: false, powerPreference: 'high-performance', failIfMajorPerformanceCaveat: false };
      let gl = c.getContext('webgl2', attrs);
      if (!gl) gl = c.getContext('webgl', attrs);
      if (gl) { probe.gl = gl; probe.canvas = c; }
    } catch (err) { /* no WebGL */ }
    return !!probe.gl;
  }
  function renderer() {
    if (shared) return shared;
    const THREE = window.THREE;
    const r = new THREE.WebGLRenderer({ canvas: probe.canvas, context: probe.gl });
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.NoToneMapping;
    r.setClearColor(0x0A0D14, 1);
    probe.canvas.className = 'gl-scene-gl';
    probe.canvas.setAttribute('aria-hidden', 'true');
    // context lost (GPU reset, a busy machine, too many contexts): every 3D view goes 2D at once, keeps its API and its
    // state ; when the browser gives the context back, three.js re-initialises itself (its own listener runs first) and
    // the views rebuild their 3D from the model (P1, 4/12/2026). A shader that fails to link on a lost context is not
    // an error of ours: three's report is kept only while the context is alive.
    r.debug.onShaderError = (gl, program, vs, fs) => {
      if (gl.isContextLost()) return;
      console.error('GLScene: shader error', gl.getProgramInfoLog(program) || '', gl.getShaderInfoLog(vs) || '', gl.getShaderInfoLog(fs) || '');
    };
    probe.canvas.addEventListener('webglcontextlost', e => {
      e.preventDefault();
      if (shared) { shared.lost = true; shared.owner = null; shared.w = shared.h = shared.pr = 0; }
      views.forEach(v => v.toFallback('contextlost'));
    });
    probe.canvas.addEventListener('webglcontextrestored', () => {
      if (!shared) return;
      shared.lost = false; shared.owner = null; shared.w = shared.h = shared.pr = 0;
      views.forEach(v => v.restore3d && v.restore3d());
    });
    shared = { renderer: r, THREE, canvas: probe.canvas, owner: null, w: 0, h: 0, pr: 0, lost: false };
    return shared;
  }

  /* ------------------------------------------------------------------ three helpers (need window.THREE) */
  function disposeTree(obj) {
    obj.traverse(o => {
      if (o.geometry) o.geometry.dispose();
      const mats = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
      mats.forEach(m => {
        Object.keys(m).forEach(k => { const v = m[k]; if (v && v.isTexture) v.dispose(); });
        if (m.uniforms) Object.values(m.uniforms).forEach(u => { if (u && u.value && u.value.isTexture) u.value.dispose(); });
        m.dispose();
      });
    });
  }
  const LINE_VERT = `
    attribute vec3 prev; attribute vec3 next; attribute float side; attribute float along; attribute float fade;
    uniform vec2 resolution; uniform float width; uniform float pr; uniform vec3 sunDir; uniform float shadowOn;
    varying float vSide; varying float vDash; varying float vFade; varying float vShadow; varying float vW;
    void main() {
      mat4 mvp = projectionMatrix * modelViewMatrix;
      vec4 c = mvp * vec4(position, 1.0);
      vec4 a = mvp * vec4(prev, 1.0);
      vec4 b = mvp * vec4(next, 1.0);
      if (c.w <= 0.001) { gl_Position = vec4(0.0, 0.0, 2.0, 1.0); return; }
      vec2 asp = vec2(resolution.x / resolution.y, 1.0);
      vec2 sc = c.xy / c.w * asp;
      vec2 sa = a.w > 0.001 ? a.xy / a.w * asp : sc;
      vec2 sb = b.w > 0.001 ? b.xy / b.w * asp : sc;
      vec2 d1 = sc - sa, d2 = sb - sc;
      float l1 = length(d1), l2 = length(d2);
      vec2 dir = vec2(1.0, 0.0);
      if (l1 > 1e-7 && l2 > 1e-7) { vec2 s = d1 / l1 + d2 / l2; dir = length(s) > 1e-4 ? normalize(s) : d2 / l2; }
      else if (l2 > 1e-7) dir = d2 / l2; else if (l1 > 1e-7) dir = d1 / l1;
      vec2 nrm = vec2(-dir.y, dir.x);
      float miter = 1.0;
      if (l1 > 1e-7 && l2 > 1e-7) { vec2 n1 = vec2(-d1.y, d1.x) / l1; miter = clamp(1.0 / max(dot(nrm, n1), 0.3), 1.0, 2.5); }
      float wpx = width * pr + 2.0;
      vec2 off = nrm * side * wpx * miter / resolution.y;
      off.x /= asp.x;
      c.xy += off * c.w;
      gl_Position = c;
      vSide = side; vW = wpx; vFade = fade;
      vDash = along * resolution.y * 0.5 * projectionMatrix[1][1] / c.w;
      vec3 wp = (modelMatrix * vec4(position, 1.0)).xyz;
      float ax = dot(wp, sunDir);
      float rr = length(wp - ax * sunDir);
      vShadow = ax < 0.0 ? shadowOn * (1.0 - smoothstep(0.985, 1.0, rr)) : 0.0;
    }`;
  const LINE_FRAG = `
    uniform vec3 color; uniform float opacity; uniform float dashOn; uniform float dashOff; uniform float pr; uniform float width;
    varying float vSide; varying float vDash; varying float vFade; varying float vShadow; varying float vW;
    void main() {
      float d = abs(vSide) * vW * 0.5;
      float hw = width * pr * 0.5;
      float a = clamp(hw + 0.5 - d, 0.0, 1.0);
      if (dashOn > 0.0) {
        float per = (dashOn + dashOff) * pr, p = mod(vDash, per), on = dashOn * pr;
        a *= smoothstep(0.0, 0.6, p) * (1.0 - smoothstep(on - 0.6, on, p));
      }
      a *= opacity * vFade * mix(1.0, 0.55, vShadow);
      if (a < 0.004) discard;
      vec3 col = mix(color, color * 0.34 + vec3(0.02, 0.025, 0.05), vShadow);
      gl_FragColor = vec4(col, a);
      #include <colorspace_fragment>
    }`;
  const MARK_VERT = `
    attribute float alpha; uniform float size; uniform float pr; uniform float scale;
    varying float vA;
    void main() { vA = alpha; gl_PointSize = size * pr * scale * (alpha > 0.0 ? 1.0 : 0.0) + 6.0 * pr; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
  const MARK_FRAG = `
    uniform vec3 color; uniform float opacity; uniform float ring; uniform float size; uniform float pr; uniform float scale;
    varying float vA;
    void main() {
      float full = size * pr * scale + 6.0 * pr;
      float r = length(gl_PointCoord - 0.5) * full;          // px from the centre
      float rad = size * pr * scale * 0.5;
      float core = 1.0 - smoothstep(rad - 1.0, rad, r);
      float edge = (1.0 - smoothstep(rad, rad + 1.6 * pr, r)) * (1.0 - core);
      float glow = exp(-pow(max(r - rad, 0.0) / (2.4 * pr), 2.0)) * 0.28 * ring;
      vec3 col = mix(color, vec3(1.0), (1.0 - smoothstep(0.0, rad * 0.55, r)) * 0.55);
      vec3 c = col * core + vec3(0.02, 0.03, 0.06) * edge + color * glow * (1.0 - core);
      float a = (core + edge * 0.85 + glow * (1.0 - core)) * vA * opacity;
      if (a < 0.004) discard;
      gl_FragColor = vec4(c, a);
      #include <colorspace_fragment>
    }`;

  function makeLine(ctx, o) {
    const THREE = ctx.THREE, cap = Math.max(2, o.capacity || 256);
    const g = new THREE.BufferGeometry();
    const dyn = n => new THREE.BufferAttribute(new Float32Array(n), n === cap * 6 ? 3 : 1).setUsage(THREE.DynamicDrawUsage);
    const P = new THREE.BufferAttribute(new Float32Array(cap * 6), 3).setUsage(THREE.DynamicDrawUsage);
    const PR = new THREE.BufferAttribute(new Float32Array(cap * 6), 3).setUsage(THREE.DynamicDrawUsage);
    const NX = new THREE.BufferAttribute(new Float32Array(cap * 6), 3).setUsage(THREE.DynamicDrawUsage);
    const SIDE = new Float32Array(cap * 2); for (let i = 0; i < cap; i++) { SIDE[2 * i] = -1; SIDE[2 * i + 1] = 1; }
    const AL = dyn(cap * 2), FA = dyn(cap * 2);
    FA.array.fill(1);
    g.setAttribute('position', P); g.setAttribute('prev', PR); g.setAttribute('next', NX);
    g.setAttribute('side', new THREE.BufferAttribute(SIDE, 1)); g.setAttribute('along', AL); g.setAttribute('fade', FA);
    const idx = []; for (let i = 0; i < cap - 1; i++) { const a = 2 * i; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    g.setIndex(idx); g.setDrawRange(0, 0);
    const d = DASH[o.dash || 'solid'] || DASH.solid;
    const u = {
      color: { value: new THREE.Color(o.color || '#ffffff') }, opacity: { value: o.opacity != null ? o.opacity : 1 }, width: { value: o.width || 1.5 },
      dashOn: { value: d[0] }, dashOff: { value: d[1] }, shadowOn: { value: o.shadow ? 1 : 0 },
      resolution: ctx.u.resolution, pr: ctx.u.pr, sunDir: ctx.u.sunDir,
    };
    const m = new THREE.ShaderMaterial({ uniforms: u, vertexShader: LINE_VERT, fragmentShader: LINE_FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = o.renderOrder || 5;
    return {
      mesh, cap,
      setPoints(arr, fade) {
        const n = Math.min(cap, (arr.length / 3) | 0);
        if (n < 2) { g.setDrawRange(0, 0); return; }
        const p = P.array, pv = PR.array, nx = NX.array, al = AL.array, fa = FA.array;
        let s = 0;
        for (let i = 0; i < n; i++) {
          const x = arr[i * 3], y = arr[i * 3 + 1], z = arr[i * 3 + 2];
          const ip = i > 0 ? i - 1 : -1, inx = i < n - 1 ? i + 1 : -1;
          const px = ip >= 0 ? arr[ip * 3] : 2 * x - arr[3], py = ip >= 0 ? arr[ip * 3 + 1] : 2 * y - arr[4], pz = ip >= 0 ? arr[ip * 3 + 2] : 2 * z - arr[5];
          const qx = inx >= 0 ? arr[inx * 3] : 2 * x - arr[(n - 2) * 3], qy = inx >= 0 ? arr[inx * 3 + 1] : 2 * y - arr[(n - 2) * 3 + 1], qz = inx >= 0 ? arr[inx * 3 + 2] : 2 * z - arr[(n - 2) * 3 + 2];
          if (i > 0) s += Math.hypot(x - arr[ip * 3], y - arr[ip * 3 + 1], z - arr[ip * 3 + 2]);
          for (let k = 0; k < 2; k++) {
            const j = (2 * i + k) * 3;
            p[j] = x; p[j + 1] = y; p[j + 2] = z; pv[j] = px; pv[j + 1] = py; pv[j + 2] = pz; nx[j] = qx; nx[j + 1] = qy; nx[j + 2] = qz;
            al[2 * i + k] = s; fa[2 * i + k] = fade ? fade[i] : 1;
          }
        }
        P.needsUpdate = PR.needsUpdate = NX.needsUpdate = AL.needsUpdate = FA.needsUpdate = true;
        g.setDrawRange(0, (n - 1) * 6);
        ctx.invalidate();
      },
      set(s) {
        if (s.opacity != null) u.opacity.value = s.opacity;
        if (s.width != null) u.width.value = s.width;
        if (s.color) u.color.value.set(s.color);
        if (s.dash) { const dd = DASH[s.dash] || DASH.solid; u.dashOn.value = dd[0]; u.dashOff.value = dd[1]; }
        if (s.shadow != null) u.shadowOn.value = s.shadow ? 1 : 0;
      },
      uniforms: u,
    };
  }
  function makeMarkers(ctx, o) {
    const THREE = ctx.THREE, n = Math.max(1, o.count || 1);
    const g = new THREE.BufferGeometry();
    const P = new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage);
    const A = new THREE.BufferAttribute(new Float32Array(n), 1).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', P); g.setAttribute('alpha', A);
    const u = { color: { value: new THREE.Color(o.color || '#fff') }, opacity: { value: 1 }, size: { value: o.size || 8 }, scale: { value: 1 }, ring: { value: o.ring === false ? 0 : 1 }, pr: ctx.u.pr };
    const pts = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: u, vertexShader: MARK_VERT, fragmentShader: MARK_FRAG, transparent: true, depthWrite: false, depthTest: !o.ghost }));
    pts.frustumCulled = false; pts.renderOrder = o.ghost ? 7 : 8;
    return {
      points: pts,
      set(k, w, alpha) { if (!w) { A.array[k] = 0; } else { P.array[k * 3] = w[0]; P.array[k * 3 + 1] = w[1]; P.array[k * 3 + 2] = w[2]; A.array[k] = alpha == null ? 1 : alpha; } P.needsUpdate = A.needsUpdate = true; },
      set_opacity(op, scale) { u.opacity.value = op; if (scale != null) u.scale.value = scale; },
    };
  }

  /** Placeholder CubeSat when sat.js (A2) is absent: a generic box with four panels. */
  function placeholderSat(THREE, o) {
    const group = new THREE.Group(); const L = { '1U': 1.135, '3U': 3.405, '6U': 3.66 }[o.size] || 1.135, W = o.size === '6U' ? 2.263 : 1;
    const body = new THREE.Mesh(new THREE.BoxGeometry(W, L, 1), new THREE.MeshStandardMaterial({ color: 0x9aa3ad, metalness: 0.7, roughness: 0.35 }));
    group.add(body);
    const panelMat = new THREE.MeshStandardMaterial({ color: 0x1b2c5a, metalness: 0.3, roughness: 0.4, emissive: 0x050a18 });
    const wings = [];
    for (let i = 0; i < 4; i++) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(W * 0.95, L * 0.95, 0.04), panelMat);
      const piv = new THREE.Group(); piv.rotation.y = i * Math.PI / 2; piv.add(p); group.add(piv); wings.push(p);
    }
    let k = 0, w = 1;
    function place() { wings.forEach(p => { p.position.set(0, 0, 0.52 + 0.9 * k); p.rotation.x = 0; p.position.x = w > 0.5 ? 0 : 0; }); }
    place();
    return {
      group, placeholder: true,
      setExplode(v) { k = v; place(); }, setWings(v) { w = v; place(); },
      update() { return false; }, pick() { return null; },
      dispose() { disposeTree(group); },
    };
  }

  /* ------------------------------------------------------------------ the 3D backend */
  function Backend3D(view) {
    const S = renderer(), THREE = S.THREE, O = NS.orbit;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(36, 1, 0.003, 2400);
    const world = new THREE.Group(); world.name = 'world'; scene.add(world);
    const inertial = new THREE.Group(); inertial.name = 'inertial'; scene.add(inertial);
    const sunLight = new THREE.DirectionalLight(0xffffff, 2.4); scene.add(sunLight);
    const fill = new THREE.HemisphereLight(0x9fb4d6, 0x0c1018, 0.55); scene.add(fill);
    const textures = new Set(), texCache = {};
    let disposed = false;
    const u = { sunDir: { value: new THREE.Vector3(1, 0, 0) }, resolution: { value: new THREE.Vector2(1, 1) }, pr: { value: 1 } };
    const colors = {};
    function cssColor(name, fb) { const v = getComputedStyle(view.el).getPropertyValue(name).trim(); return /^#|^rgb/.test(v) ? v : fb; }
    Object.keys(STATUS).forEach(k => { colors[k] = cssColor(STATUS[k][0], STATUS[k][1]); });
    colors.text = cssColor('--n-text', '#ECEAE4'); colors.text2 = cssColor('--n-text-2', '#A7ADB8'); colors.accent = cssColor('--n-accent', '#7FB2FF');
    const ctx = {
      THREE, scene, camera, world, inertial, u, colors, view, sunLight,
      invalidate: () => view.invalidate(),
      reduced: reducedNow,
      settings: () => view.q.settings,
      statusColor: s => colors[s] || colors.imagined, statusDash: s => (STATUS[s] || STATUS.imagined)[2], statusAlpha: s => (STATUS[s] || STATUS.imagined)[3],
      line: o => makeLine(ctx, o), markers: o => makeMarkers(ctx, o), disposeTree,
      blankTexture() { const t = new THREE.DataTexture(new Uint8Array([2, 4, 10, 255]), 1, 1); t.needsUpdate = true; textures.add(t); return t; },
      autoDayKey() { const T = window.GL_TEX || {}; if (T.earthDay) return 'earthDay'; return view.w * view.q.settings.pr > 900 && view.q.settings.level < 3 && !env().phone ? 'earthDay' : 'day1k'; },
      texture(key) {
        if (texCache[key]) return texCache[key];
        texCache[key] = needTex(key).then(uri => {
          if (!uri || disposed) return null;
          const img = new Image(); img.src = uri;
          return img.decode().then(() => {
            if (disposed) return null;
            const t = new THREE.Texture(img);
            t.colorSpace = key === 'clouds' ? THREE.NoColorSpace : THREE.SRGBColorSpace;
            t.anisotropy = Math.min(8, S.renderer.capabilities.getMaxAnisotropy());
            t.needsUpdate = true; textures.add(t);
            return t;
          });
        }).catch(() => null);
        return texCache[key];
      },
    };
    const earth = NS.earth.build(ctx, view.model.earth);
    const stars = NS.stars.build(ctx);
    // object view (mode 'object'): the model alone under a studio light (key, cool rim, environment for the metals),
    // ACES tone mapping set per view at render time (the renderer is shared with the Earth views of the page)
    const objectMode = view.opts.mode === 'object';
    let envRT = null, rim = null;
    if (objectMode) {
      stars.points.visible = false; stars.sun.visible = false;
      sunLight.color.set(0xFFF4E6); sunLight.intensity = 2.8;
      rim = new THREE.DirectionalLight(0x9DB7FF, 1.1); scene.add(rim);
      fill.color.set(0x223047); fill.groundColor.set(0x0d1f3a); fill.intensity = 0.35;
      try { if (view.opts.env !== false && window.GLSatModel && GLSatModel.kit && GLSatModel.kit.environment) { envRT = GLSatModel.kit.environment(THREE, S.renderer, view.opts.env || 'studio'); scene.environment = envRT.texture; } } catch (e) { envRT = null; }
    }

    // Earth's shadow, a cylinder of one Earth radius along the anti-Sun direction
    const SH_L = 7;
    const shGeo = new THREE.CylinderGeometry(1, 1, SH_L, 96, 1, true); shGeo.translate(0, SH_L / 2, 0);
    const shMat = new THREE.ShaderMaterial({
      uniforms: { opacity: { value: 0 }, len: { value: SH_L } },
      vertexShader: 'varying vec3 vN; varying vec3 vW; varying float vY; void main(){ vY = position.y; vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }',
      // a dark, discreet volume (never a light fan): it darkens what lies in the shadow, with a faint slate rim
      fragmentShader: 'uniform float opacity; uniform float len; varying vec3 vN; varying vec3 vW; varying float vY; void main(){ vec3 v = normalize(cameraPosition - vW); float e = 1.0 - abs(dot(normalize(vN), v)); float f = 1.0 - smoothstep(0.0, len * 0.75, vY); f *= f; float body = 0.22 * (1.0 - 0.5 * e); float rim = 0.05 * pow(e, 10.0); vec3 c = mix(vec3(0.0, 0.004, 0.012), vec3(0.16, 0.2, 0.28), rim / (body + rim)); float a = opacity * (body + rim) * f; gl_FragColor = vec4(c, a); \n#include <colorspace_fragment>\n }',
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
    });
    const shadow = new THREE.Mesh(shGeo, shMat); shadow.renderOrder = 4; shadow.name = 'earth-shadow'; shadow.visible = false;
    scene.add(shadow);
    const shadowRing = makeLine(ctx, { color: colors.text2, width: 1, opacity: 0, dash: 'dashed', capacity: 97 });
    scene.add(shadowRing.mesh);

    const orbits = new Map(), stations = new Map();
    let satModel = null, satModelKey = '', arrows = null, versions = {}, free = null;   // free: free paths and objects (free.js)
    const raycaster = new THREE.Raycaster();

    function orbitExtras(ob) {
      ob.footprint = NS.swath.footprint(ctx, ob.color);
      ob.ribbon = ob.opts.swathKm > 0 ? NS.swath.ribbon(ctx, ob.color) : null;
    }
    function sync() {
      const m = view.model;
      if (versions.earth !== m.v.earth) { versions.earth = m.v.earth; earth.set(m.earth); }
      orbits.forEach((ob, id) => { const e = m.orbits.get(id); if (!e || e.v !== ob.v) { disposeOrbit(ob); orbits.delete(id); } });
      m.orbits.forEach((e, id) => {
        if (orbits.has(id)) return;
        const ob = O.build3d(ctx, id, e.spec, e.opts); ob.v = e.v; orbitExtras(ob); orbits.set(id, ob);
      });
      if (versions.stations !== m.v.stations) { versions.stations = m.v.stations; stations.forEach(disposeStation); stations.clear(); m.stations.forEach(st => stations.set(st.id, buildStation(st))); }
      if (versions.sat !== m.v.sat) { versions.sat = m.v.sat; buildSat(); }
      if (m.free && NS.free) { if (!free) free = NS.free.build(ctx); free.sync(m.free); }
      view.invalidate();
    }
    function disposeOrbit(ob) { ob.dispose(); ob.footprint && ob.footprint.dispose(); ob.ribbon && ob.ribbon.dispose(); }
    function buildStation(st) {
      const g = { st, marker: makeMarkers(ctx, { count: 1, color: colors.text, size: 7 }), cap: NS.swath.cap(ctx, colors.accent), link: makeLine(ctx, { color: colors.real, width: 2, opacity: 0.95, capacity: 2, renderOrder: 9 }) };
      g.w = O.llToThree(st.lat, st.lon, 1.002); g.unit = O.llToThree(st.lat, st.lon, 1);
      g.marker.set(0, g.w, 1); world.add(g.marker.points); world.add(g.link.mesh);
      if (NS.ground && NS.ground.create) { try { g.custom = NS.ground.create(ctx, st); if (g.custom && g.custom.object) world.add(g.custom.object); } catch (e) { g.custom = null; } }
      return g;
    }
    function disposeStation(g) { world.remove(g.marker.points); disposeTree(g.marker.points); world.remove(g.link.mesh); disposeTree(g.link.mesh); g.cap.dispose(); if (g.custom) { if (g.custom.object) world.remove(g.custom.object); g.custom.dispose && g.custom.dispose(); } }
    function buildSat() {
      const so = view.model.sat;
      if (satModel) { scene.remove(satModel.group); satModel.dispose(); satModel = null; }
      if (!so) return;
      // the SAME object as model.sat.opts (defaults filled in place): satellite().setWings / setExplode write there and
      // the frame reads satModel.opts ; a copy here left the 3U folded after setWings(1) (bug P1, studio-vues)
      const o = Object.assign(so.opts, Object.assign({ size: '1U', wings: 0, explode: 0, generic: true }, so.opts));
      try {
        satModel = window.GLSatModel ? GLSatModel.create(THREE, { size: o.size, wings: o.wings, explode: o.explode, antennas: o.antennas != null ? o.antennas : 1, quality: view.q.settings.level >= 3 ? 'low' : 'high', reduced: reducedNow() }) : placeholderSat(THREE, o);
      } catch (e) { satModel = placeholderSat(THREE, o); }
      satModel.id = so.id; satModel.opts = o;
      scene.add(satModel.group);
    }
    function buildArrows() {
      const a = { v: makeLine(ctx, { color: colors.accent, width: 2.4, capacity: 2, renderOrder: 9 }), g: makeLine(ctx, { color: colors.text, width: 2.4, capacity: 2, renderOrder: 9 }) };
      const head = c => new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.045, 18), new THREE.MeshBasicMaterial({ color: c, transparent: true, depthWrite: false }));
      a.hv = head(colors.accent); a.hg = head(colors.text);
      [a.v.mesh, a.g.mesh, a.hv, a.hg].forEach(x => { x.renderOrder = 9; scene.add(x); });
      return a;
    }
    const tmpV = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
    function placeHead(m, from, to) { m.position.set(...to); tmpV.set(to[0] - from[0], to[1] - from[1], to[2] - from[2]).normalize(); m.quaternion.setFromUnitVectors(up, tmpV); }

    /** Per-frame update of everything that depends on time and state parameters. */
    function frame(ms, P, dt) {
      const g = O.gmst(ms), s = O.sunEci(ms), sd = O.toThree(O.eciToEcef([s.x, s.y, s.z], g));
      u.sunDir.value.set(sd[0], sd[1], sd[2]);
      inertial.rotation.y = -g;
      if (!objectMode) sunLight.position.set(sd[0] * 10, sd[1] * 10, sd[2] * 10);
      let moving = false;
      const vstate = { reduced: reducedNow() };
      const focus = view.focusId();
      orbits.forEach((ob, id) => {
        ob.update(ms, vstate);
        const isF = id === focus, hov = view.hoverK(id);
        ob.setEmphasis(view.emphasisK(id, P), hov);
        const st = ob.state(0);
        const satW = st ? O.toThree(st.ecef, 1 / O.RE) : null;
        const fp = Math.max(isF ? P.footprint : 0, ob.opts.footprint ? 1 : 0);
        ob.footprint.update(satW, st ? st.altKm : 500, ob.opts.minElDeg || 10, fp);
        if (ob.ribbon) {
          const per = O.periodS(ob.def, ms) * 1000, step = Math.max(10000, Math.round(per / 240 / 1000) * 1000), pts = [];
          const span = vstate.reduced ? per * 2 : per * 0.6;
          for (let t = Math.floor((ms - span) / step) * step; t <= ms; t += step) { const s2 = O.stateAt(ob.def, Math.min(t, ms), 0); if (s2) { const ll = O.ecefToLl(s2.ecef); pts.push(...O.llToThree(ll.lat, ll.lon, 1)); } }
          ob.ribbon.update(new Float32Array(pts), ob.opts.swathKm / 2 / O.RE, P.swath * (isF ? 1 : P.others));
        }
      });
      // focus satellite: model, arrows
      const fob = orbits.get(focus), fst = fob ? fob.state(0) : null;
      const fW = fst ? O.toThree(fst.ecef, 1 / O.RE) : null;
      if (satModel) {
        const attached = fob && satModel.id === focus && fW;
        const sc = attached ? 0.055 * P.satScale : 1;
        satModel.group.visible = attached ? P.satScale > 0.02 : !fob || satModel.id !== focus;
        if (attached) {
          satModel.group.position.set(fW[0], fW[1], fW[2]);
          tmpV.set(fW[0], fW[1], fW[2]).normalize(); satModel.group.quaternion.setFromUnitVectors(up, tmpV);
          satModel.group.scale.setScalar(sc);
        } else { satModel.group.position.set(0, 0, 0); satModel.group.scale.setScalar(1); }
        const ex = Math.max(P.explode, satModel.opts.explode || 0);
        if (satModel.lastEx !== ex) { satModel.lastEx = ex; (satModel.setExplode || satModel.explode || (() => {})).call(satModel, ex, { instant: vstate.reduced }); }
        const wi = satModel.opts.wings != null ? satModel.opts.wings : P.wings;
        if (satModel.lastWi !== wi && satModel.setWings) { satModel.lastWi = wi; satModel.setWings(wi); }
        if (satModel.update && satModel.update(dt / 1000)) moving = true;
      }
      if (P.arrows > 0.01 && fst) {
        if (!arrows) arrows = buildArrows();
        const vn = Math.hypot(...fst.vel); // inertial velocity direction, expressed in the Earth-fixed frame
        const vi = O.toThree(O.eciToEcef(fst.vel, fst.gmst)), L = 0.22 * P.arrows;
        const vEnd = [fW[0] + vi[0] / vn * L, fW[1] + vi[1] / vn * L, fW[2] + vi[2] / vn * L];
        const r = Math.hypot(...fW), gEnd = fW.map(x => x - x / r * Math.max(0.03, (r - 1) * 0.8) * P.arrows);
        arrows.v.setPoints(new Float32Array([...fW, ...vEnd])); arrows.g.setPoints(new Float32Array([...fW, ...gEnd]));
        placeHead(arrows.hv, fW, vEnd); placeHead(arrows.hg, fW, gEnd);
        [arrows.v, arrows.g].forEach(l => l.set({ opacity: P.arrows }));
        arrows.hv.material.opacity = arrows.hg.material.opacity = P.arrows;
        [arrows.v.mesh, arrows.g.mesh, arrows.hv, arrows.hg].forEach(x => { x.visible = true; });
        view.arrowEnds = { v: vEnd, g: gEnd };
      } else if (arrows) { [arrows.v.mesh, arrows.g.mesh, arrows.hv, arrows.hg].forEach(x => { x.visible = false; }); view.arrowEnds = null; }
      // shadow cylinder
      const anyShadow = [...orbits.values()].some(ob => ob.opts.shadow);
      const shK = Math.max(P.shadow, anyShadow ? 1 : 0);
      shadow.visible = shK > 0.01; shMat.uniforms.opacity.value = shK;
      if (shadow.visible) { tmpV.set(-sd[0], -sd[1], -sd[2]); shadow.quaternion.setFromUnitVectors(up, tmpV); }
      if (shK > 0.01) { shadowRing.setPoints(NS.swath.circle([-sd[0], -sd[1], -sd[2]], Math.PI / 2, 1.001)); shadowRing.set({ opacity: 0.5 * shK }); } else shadowRing.set({ opacity: 0 });
      // stations: contact with the focus satellite (or any satellite when none is in focus)
      const contacts = [];
      stations.forEach(gs => {
        const st = gs.st, minEl = st.minElDeg != null ? st.minElDeg : 10;
        let best = null;
        orbits.forEach((ob, id) => { if (focus && id !== focus) return; const s2 = ob.state(0); if (!s2) return; const el = O.elevationDeg(s2.ecef, st.lat, st.lon); if (el >= minEl && (!best || el > best.el)) best = { id, el, s: s2, color: ob.color }; });
        if (best) { const w = O.toThree(best.s.ecef, 1 / O.RE); gs.link.setPoints(new Float32Array([...gs.w, ...w])); gs.link.set({ color: best.color, opacity: 0.95 }); gs.link.mesh.visible = true; contacts.push(st.id); }
        else gs.link.mesh.visible = false;
        const capK = Math.max(P.cones, st.cap ? 1 : 0);
        const fo = orbits.get(focus) || [...orbits.values()][0], hKm = fo && fo.state(0) ? fo.state(0).altKm : 500;
        gs.cap.update(gs.unit, hKm, minEl, capK, !!best);
        if (gs.custom && gs.custom.update) { try { if (gs.custom.update(dt / 1000, { contact: best ? { id: best.id, el: best.el, world: O.toThree(best.s.ecef, 1 / O.RE) } : null, reduced: vstate.reduced })) moving = true; } catch (e) { /* model error: keep the marker */ } }
      });
      view.contacts = contacts;
      if (free && free.frame(ms, P, dt)) moving = true;
      return moving;
    }
    function setSize(w, h, pr) { u.resolution.value.set(w * pr, h * pr); u.pr.value = pr; camera.aspect = w / h; camera.updateProjectionMatrix(); }
    function applyCamera(rig) {
      const p = rig.position();
      camera.position.set(p[0], p[1], p[2]); camera.up.set(0, 1, 0); camera.lookAt(0, 0, 0);
      const v = rig.view;
      if (v.shiftX || v.shiftY) camera.setViewOffset(view.w, view.h, -v.shiftX * view.w, -v.shiftY * view.h, view.w, view.h); else camera.clearViewOffset();
      camera.updateMatrixWorld();
      stars.update(camera);
      if (objectMode) {
        const d = Math.hypot(p[0], p[1], p[2]) || 1, rx = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0), uy = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
        sunLight.position.set(p[0] * 0.8, p[1] * 0.8, p[2] * 0.8).addScaledVector(rx, d * 0.7).addScaledVector(uy, d * 0.9);
        rim.position.set(-p[0], -p[1], -p[2]).addScaledVector(rx, -d * 0.5).addScaledVector(uy, d * 0.4);
      }
    }
    function render() {
      const r = S.renderer, w = view.w, h = view.h, pr = view.q.settings.pr;
      const multi = live3d().length > 1;
      r.toneMapping = objectMode ? THREE.ACESFilmicToneMapping : THREE.NoToneMapping; r.toneMappingExposure = 1;
      if (!multi) {
        if (S.canvas.parentNode !== view.stage) { view.stage.insertBefore(S.canvas, view.stage.firstChild); if (view.copy) view.copy.hidden = true; }
        if (S.owner !== view || S.w !== w || S.h !== h || S.pr !== pr) { r.setPixelRatio(pr); r.setSize(w, h, false); S.owner = view; S.w = w; S.h = h; S.pr = pr; }
        r.setScissorTest(false); r.setViewport(0, 0, w, h);
        r.render(scene, camera);
      } else {
        if (S.canvas.parentNode) S.canvas.parentNode.removeChild(S.canvas);
        const all = live3d(), mw = Math.max(...all.map(v => Math.ceil(v.w * v.q.settings.pr))), mh = Math.max(...all.map(v => Math.ceil(v.h * v.q.settings.pr)));
        if (S.owner !== 'multi' || S.w !== mw || S.h !== mh) { r.setPixelRatio(1); r.setSize(mw, mh, false); S.owner = 'multi'; S.w = mw; S.h = mh; S.pr = 1; }
        const pw = Math.ceil(w * pr), ph = Math.ceil(h * pr);
        r.setViewport(0, 0, pw, ph); r.setScissor(0, 0, pw, ph); r.setScissorTest(true);
        r.render(scene, camera);
        if (!view.copy) { view.copy = document.createElement('canvas'); view.copy.className = 'gl-scene-gl'; view.copy.setAttribute('aria-hidden', 'true'); view.stage.insertBefore(view.copy, view.stage.firstChild); }
        view.copy.hidden = false;
        if (view.copy.width !== pw || view.copy.height !== ph) { view.copy.width = pw; view.copy.height = ph; }
        const c2 = view.copy.getContext('2d'); c2.clearRect(0, 0, pw, ph); c2.drawImage(S.canvas, 0, mh - ph, pw, ph, 0, 0, pw, ph);
      }
    }
    const pv = new THREE.Vector3();
    function project(w) {
      pv.set(w[0], w[1], w[2]).project(camera);
      const cp = camera.position, d = [w[0] - cp.x, w[1] - cp.y, w[2] - cp.z];
      const a = d[0] * d[0] + d[1] * d[1] + d[2] * d[2], b = 2 * (cp.x * d[0] + cp.y * d[1] + cp.z * d[2]), c = cp.x * cp.x + cp.y * cp.y + cp.z * cp.z - 0.994;
      const disc = b * b - 4 * a * c; let occ = false;
      if (earth.group.visible && disc > 0) { const t1 = (-b - Math.sqrt(disc)) / (2 * a); occ = t1 > 0 && t1 < 0.999; }
      const inView = pv.z < 1 && pv.z > -1;
      return { x: (pv.x * 0.5 + 0.5) * view.w, y: (-pv.y * 0.5 + 0.5) * view.h, front: inView && !occ, inView };
    }
    /** The Earth's disk on screen { x, y, r } (px), or null: labels of points behind the Earth keep off it (P1). */
    const dv = new THREE.Vector3(), rv = new THREE.Vector3();
    function earthDisk() {
      if (!earth.group.visible) return null;
      const cp = camera.position, D = cp.length(); if (D <= 1.001) return null;
      dv.copy(cp).divideScalar(D); rv.setFromMatrixColumn(camera.matrixWorld, 0).normalize();
      const c = project([0, 0, 0]);
      pv.copy(dv).multiplyScalar(1 / D).addScaledVector(rv, Math.sqrt(1 - 1 / (D * D))).project(camera);
      const x = (pv.x * 0.5 + 0.5) * view.w, y = (-pv.y * 0.5 + 0.5) * view.h;
      return { x: c.x, y: c.y, r: Math.hypot(x - c.x, y - c.y) * 1.02 };
    }
    function pickables() {
      const list = [];
      const g = inertial.rotation.y, c = Math.cos(g), s = Math.sin(g);
      orbits.forEach(ob => ob.pickables().forEach(p => {
        if (p.inertial) { const src = p.poly, out = new Float32Array(src.length); for (let i = 0; i < src.length; i += 3) { out[i] = src[i] * c + src[i + 2] * s; out[i + 1] = src[i + 1]; out[i + 2] = -src[i] * s + src[i + 2] * c; } p = Object.assign({}, p, { poly: out }); }
        list.push(p);
      }));
      stations.forEach(gs => list.push({ kind: 'station', id: gs.st.id, world: gs.w, r: 12 }));
      return list;
    }
    function pickPart(x, y) {
      if (!satModel || !satModel.group.visible || !satModel.pick) return null;
      raycaster.setFromCamera(new THREE.Vector2(x / view.w * 2 - 1, -(y / view.h) * 2 + 1), camera);
      try { return satModel.pick(raycaster); } catch (e) { return null; }
    }
    function highlightPart(id) { if (satModel && satModel.highlight) satModel.highlight(id); }
    function satWorld(id) {
      const [oid, k] = String(id).split(':'), ob = orbits.get(oid);
      const st = ob && ob.state(+k || 0); return st ? O.toThree(st.ecef, 1 / O.RE) : null;
    }
    function dispose() {
      disposed = true;
      orbits.forEach(disposeOrbit); orbits.clear(); stations.forEach(disposeStation); stations.clear();
      if (satModel) { scene.remove(satModel.group); satModel.dispose(); satModel = null; }
      if (free) { free.dispose(); free = null; }
      earth.dispose(); stars.dispose();
      if (envRT) { envRT.dispose(); envRT = null; scene.environment = null; }
      if (rim) { scene.remove(rim); rim.dispose(); rim = null; }
      scene.remove(shadow); disposeTree(shadow); scene.remove(shadowRing.mesh); disposeTree(shadowRing.mesh);
      if (arrows) { [arrows.v.mesh, arrows.g.mesh, arrows.hv, arrows.hg].forEach(x => { scene.remove(x); disposeTree(x); }); arrows = null; }
      disposeTree(scene);
      textures.forEach(t => t.dispose()); textures.clear();
      if (S.canvas.parentNode === view.stage) view.stage.removeChild(S.canvas);
      if (S.owner === view) S.owner = null;
      S.renderer.renderLists.dispose();
    }
    return { kind: '3d', sync, frame, setSize, applyCamera, render, project, earthDisk, pickables, pickPart, highlightPart, satWorld, dispose, earth, orbits, scene, camera, ctx, get satModel() { return satModel; } };
  }

  /* ------------------------------------------------------------------ views and the global loop */
  const views = new Set();
  const live3d = () => [...views].filter(v => v.backend && v.backend.kind === '3d' && v.on);
  let raf = 0, lastT = 0;
  function schedule() { if (!raf) raf = requestAnimationFrame(tick); }
  function tick(t) {
    raf = 0;
    const dt = lastT ? Math.min(250, t - lastT) : 16; lastT = t;
    let again = false;
    views.forEach(v => { if (v.on && v.backend && v.step(t, dt)) again = true; });
    if (again) schedule(); else lastT = 0;
  }
  document.addEventListener('visibilitychange', () => { views.forEach(v => v.updateActive()); });

  function create(el, opts = {}) {
    if (!el) throw new Error('GLScene.create: container missing');
    opts = Object.assign({ quality: 'auto', label: 'Scène 3D', rate: 0, zoom: false }, opts);
    const listeners = { pick: new Set(), state: new Set(), ready: new Set(), frame: new Set() };
    const emit = (name, ev) => listeners[name] && listeners[name].forEach(fn => { try { fn(ev); } catch (e) { setTimeout(() => { throw e; }); } });
    const objectMode = opts.mode === 'object';
    const model = {
      earth: { night: true, clouds: true, terminator: true, senegal: true, dakar: true, atmosphere: true, textures: 'auto' },
      orbits: new Map(), stations: [], sat: null, v: { earth: 1, stations: 1, sat: 1 }, ver: 1,
    };
    if (objectMode) {   // the object view: the model alone, no Earth, no stars, studio light
      Object.assign(model.earth, { visible: false, night: false, clouds: false, terminator: false, senegal: false, dakar: false, atmosphere: false });
      model.sat = { id: 'object', opts: { size: opts.size || '1U', wings: opts.wings != null ? opts.wings : 1, explode: opts.explode || 0, antennas: 1, generic: true } };
    }
    let time = opts.time != null ? +new Date(opts.time) : Date.now(), clock = null, rate = Number(opts.rate) || 0;
    let userPaused = false, onScreen = true, focus = null, stateName = 'repos', selected = null, selDim = 0.2;
    const hover = { kind: null, id: null }, hoverAnim = new Map();

    // DOM
    if (getComputedStyle(el).position === 'static') el.style.position = 'relative';
    el.classList.add('gl-scene');
    if (!el.hasAttribute('data-surface')) el.setAttribute('data-surface', 'night');
    if (!el.getAttribute('role')) el.setAttribute('role', 'group');
    el.setAttribute('aria-roledescription', 'scène 3D');
    if (!el.getAttribute('aria-label')) el.setAttribute('aria-label', opts.label);
    let still = null;
    if (opts.still) {
      still = document.createElement('img'); still.className = 'gl-scene-still'; still.alt = ''; still.decoding = 'async';
      still.src = /^(https?:|data:|\/|\.)/.test(opts.still) ? opts.still : ASSETS + opts.still;
      el.insertBefore(still, el.firstChild);
    }
    const stage = document.createElement('div');
    stage.className = 'gl-scene-stage'; stage.tabIndex = 0;
    stage.setAttribute('role', 'img');
    stage.setAttribute('aria-label', opts.label + (opts.mode === 'object' ? '. Flèches : faire tourner la maquette' : '. Flèches : faire tourner la Terre') + (opts.zoom ? ' ; + et − : rapprocher ou éloigner.' : '.'));
    // the finger and the page (DESIGN.md §12) : a scene that is the whole canvas of a workspace takes every gesture ;
    // a scene in something that scrolls (the home page, a lesson, a sheet) lets vertical swipes scroll it (pan-y) and
    // turns on horizontal ones. In the full-screen view (GLFullscreen) the scene takes every gesture again.
    const scrollsAround = () => { for (let a = el.parentElement; a && a !== document.body; a = a.parentElement) { if (/(auto|scroll)/.test(getComputedStyle(a).overflowY)) return true; } return false; };
    stage.style.touchAction = opts.touch || (el.closest('.gl-app') && !scrollsAround() ? 'none' : 'pan-y');
    el.insertBefore(stage, still ? still.nextSibling : el.firstChild);
    const layer = document.createElement('div'); layer.className = 'gl-scene-labels';
    el.insertBefore(layer, stage.nextSibling);

    const v = {
      el, stage, layer, opts, model, backend: null, w: 1, h: 1, on: true, dirty: true, copy: null, contacts: [], arrowEnds: null,
      q: null, cam: null, states: null, labels: null, lastRender: 0, lastStep: 0,
    };
    v.invalidate = () => { v.dirty = true; if (v.on) schedule(); };
    v.focusId = () => (selected && model.orbits.has(selected) ? selected : focus && model.orbits.has(focus) ? focus : (model.orbits.keys().next().value || null));
    v.hoverK = id => (hoverAnim.get(id) || 0);
    /** Opacity factor of an orbit: 1 in focus, the state's « others » otherwise ; with a selection (scene.select) the
     *  other orbits fall to selDim (20 % by default) ; a hovered orbit comes back ; opts.opacity multiplies. */
    v.emphasisK = (id, P) => {
      const sel = selected && model.orbits.has(selected) ? selected : null, e = model.orbits.get(id);
      let k = sel ? (id === sel ? 1 : Math.min(P.others, selDim)) : (id === v.focusId() ? 1 : P.others);
      const h = hoverAnim.get(id) || 0; if (h) k = Math.max(k, k + (0.85 - k) * h);
      if (e && typeof e.opts.opacity === 'number' && id !== sel) k *= Math.max(0, Math.min(1, e.opts.opacity));   // the selected orbit is drawn in full
      return k;
    };
    v.updateActive = () => { const was = v.on; v.on = onScreen && !document.hidden && !userPaused && !disposed; if (v.on && !was) { v.lastStep = 0; if (v.q) v.q.reset(); v.invalidate(); } };
    let disposed = false;

    const api = {
      get kind() { return v.backend ? v.backend.kind : null; },
      ready: null,
      setEarth(o) { Object.assign(model.earth, o || {}); model.v.earth++; sync(); return api; },
      setTime(t) {
        if (t && typeof t === 'object' && typeof t.now === 'function') { clock = t; time = +clock.now(); }
        else { clock = null; time = +new Date(t); }
        v.invalidate(); return api;
      },
      time: () => time,
      rate(x) { if (x == null) return rate; rate = Number(x) || 0; v.invalidate(); return api; },
      setOrbit(id, spec, o) {
        if (!id || !spec) return api;
        const e = { spec: Object.assign({}, spec), opts: Object.assign({}, o || {}), v: ++model.ver };
        model.orbits.set(String(id), e);
        if (spec.kind === 'tle') needSgp4().then(sync, () => { /* SGP4 missing: orbit stays empty */ });
        else sync();
        setLabelFor(String(id), e);
        return api;
      },
      removeOrbit(id) { model.orbits.delete(String(id)); if (v.labels) { v.labels.remove('sat:' + id); } if (focus === id) focus = null; if (selected === String(id)) api.select(null); sync(); return api; },
      setSatellite(id, o, so) {
        // { animate: true }: same satellite, same size -> keep the model, its springs carry wings, antennas and explode
        if (id != null && so && so.animate && model.sat && model.sat.id === String(id) && ((o && o.size) || '1U') === (model.sat.opts.size || '1U')) {
          Object.assign(model.sat.opts, o || {});
          const m = v.backend && v.backend.satModel;
          if (m && o && o.antennas != null && m.setAntennas) m.setAntennas(o.antennas);
          if (o && o.explode != null) refitObject();
          v.invalidate(); return api;
        }
        model.sat = id == null ? null : { id: String(id), opts: Object.assign({ generic: true }, o || {}) }; model.v.sat++; sync(); return api;
      },
      /** The satellite model without a rebuild (springs): setWings, setExplode, setAntennas, highlight, focus, anchor. */
      satellite() { return satHandle; },
      /** Puts one orbit forward: its label stays visible, the others fall to o.others (0.2). null: back to normal. */
      select(id, o = {}) {
        selected = id == null ? null : String(id); selDim = o.others != null ? Math.max(0, Math.min(1, +o.others)) : 0.2;
        if (selected) focus = selected;
        if (v.labels) v.labels.select(selected ? 'sat' : null, selected);
        v.invalidate(); return api;
      },
      get selected() { return selected; },
      /** Elevation (degrees) of a satellite seen from a station of setStations, at the scene's instant (null if unknown). */
      elevation(stationId, orbitId) {
        const O = NS.orbit, st = model.stations.find(s => s.id === String(stationId)), oid = orbitId != null ? String(orbitId) : v.focusId();
        const e = oid && model.orbits.get(oid);
        if (!O || !st || !e) return null;
        try {
          let d = defCache.get(oid);
          if (!d || d.v !== e.v) { d = { v: e.v, def: O.define(e.spec) }; defCache.set(oid, d); }
          const s = O.stateAt(d.def, time, 0);
          return s ? O.elevationDeg(s.ecef, st.lat, st.lon) : null;
        } catch (err) { return null; }
      },
      /** Object view: put a part or a section forward (it slides out, the others fade) -> { center, radius } | null. */
      part(id) { return satHandle.focus(id); },
      /** Object view: screen positions of the hotspots of the parts -> [{ id, x, y, front }] (call on 'frame'). */
      anchors(ids) {
        const b = v.backend, m = b && b.satModel;
        if (!m || !m.anchor || !b.camera) return [];
        const list = ids || (m.parts || []).map(p => p.id);
        return list.map(id => {
          let w = null; try { w = m.anchor(id, null, b.camera.position); } catch (e) { w = null; }
          if (!w) return null;
          const p = b.project([w.x, w.y, w.z]);
          return { id, x: p.x, y: p.y, front: p.inView };
        }).filter(Boolean);
      },
      setStations(list) {
        model.stations = (list || []).map(s => Object.assign({ minElDeg: 10, kind: 'yagi' }, s, { id: String(s.id) }));
        model.v.stations++;
        if (v.labels) { [...v.labels.items.keys()].filter(k => k.startsWith('st:')).forEach(k => v.labels.remove(k)); model.stations.forEach(setStationLabel); }
        sync(); return api;
      },
      state(name, o) { if (!v.states) { stateName = name; return true; } const ok = v.states.go(name, o); if (ok) { stateName = name; v.invalidate(); } return ok; },
      defineState(name, params) { if (v.states) v.states.define(name, params); else pendingStates.push([name, params]); return api; },
      flyTo(target, o = {}) {
        if (!v.cam) return api.ready.then(() => api.flyTo(target, o));
        const ms = o.ms != null ? o.ms : 1200, red = reducedNow();
        // on-demand rendering: every branch asks for a frame, or the flight never moves nor ends (S6, 4/12/2026)
        if (target === 'senegal') { v.autoFit = false; const p = v.cam.flyTo({ lat: 14.4, lon: -14.6, dist: o.dist || 1.9 }, { ms, reduced: red }); v.invalidate(); return p; }
        if (target === 'earth' || (target && target.orbit && o.above == null)) {
          // the whole Earth with the orbit around it: centred between the satellite (if any) and the Sun, fitted with a margin
          if (target.orbit) focus = String(target.orbit);
          const w = target.orbit && v.backend && v.backend.satWorld(String(target.orbit));
          const ss = NS.orbit.subSolar(time), sd = NS.orbit.llToThree(ss.lat, ss.lon, 1);
          let d = w ? w.map(x => x / Math.hypot(...w)) : NS.orbit.llToThree(16, -17.45, 1);
          d = d.map((x, i) => x + 0.55 * sd[i]); const dl = Math.hypot(...d) || 1;
          const ll = NS.camera.toLL(d.map(x => x / dl)), hKm = w ? (Math.hypot(...w) - 1) * 6378.137 : 0;
          v.autoFit = true; const p = v.cam.flyTo({ lat: Math.max(-60, Math.min(60, ll.lat)), lon: ll.lon, dist: fitDist(Math.max(1.16, 1 + hKm / 6378.137 + 0.08)), shiftX: 0, shiftY: 0 }, { ms, reduced: red });
          v.invalidate(); return p;
        }
        if (target && target.orbit) {
          v.autoFit = false;
          const id = String(target.orbit); focus = id;
          const ll = () => { const w = v.backend && v.backend.satWorld(id); if (!w) return null; const r = Math.hypot(...w); const q = NS.camera.toLL(w.map(x => x / r)); return { lat: q.lat, lon: q.lon, dist: r + (o.above || 0.9) }; };
          const first = ll();
          const p = v.cam.flyTo(first || {}, { ms, reduced: red });
          p.then(res => { if (res.done && !red) v.cam.follow(ll); });
          v.invalidate();
          return p;
        }
        const t = target || {};
        if (t.altKm != null || t.dist != null) v.autoFit = false;
        const p = v.cam.flyTo({ lat: t.lat, lon: t.lon, dist: t.altKm != null ? 1 + t.altKm / 6378.137 : t.dist, shiftX: t.shiftX, shiftY: t.shiftY }, { ms, reduced: red });
        v.invalidate(); return p;
      },
      follow(id, o = {}) {
        if (!v.cam) { api.ready.then(() => api.follow(id, o)); return api; }
        if (id == null) { v.cam.follow(null); return api; }
        const sid = String(id); focus = sid;
        v.cam.follow(() => { const w = v.backend && v.backend.satWorld(sid); if (!w) return null; const r = Math.hypot(...w), q = NS.camera.toLL(w.map(x => x / r)); return { lat: q.lat, lon: q.lon, dist: o.dist || v.cam.view.dist }; });
        v.invalidate(); return api;
      },
      on(name, fn) { if (!listeners[name]) listeners[name] = new Set(); listeners[name].add(fn); return () => listeners[name].delete(fn); },
      quality(mode) { if (mode && v.q) { v.q.set(mode); applyQuality(); } return v.q ? v.q.settings : null; },
      pause() { userPaused = true; v.updateActive(); return api; },
      resume() { userPaused = false; v.lastStep = 0; v.updateActive(); return api; },
      info() {
        const elevations = {};
        model.stations.forEach(s => { const el = api.elevation(s.id); if (el != null) elevations[s.id] = Math.round(el * 10) / 10; });
        return { kind: api.kind, mode: objectMode ? 'object' : 'earth', quality: v.q && v.q.settings, state: stateName, focus: v.focusId(), selected, time, contacts: v.contacts.slice(), elevations, size: [v.w, v.h] };
      },
      /** Asks for one more image (a page that changed something the scene cannot see). */
      invalidate() { v.invalidate(); return api; },
      /** Free paths and objects (free.js, loaded on demand ; positions in km, scene axes): see free.js. */
      setPath(id, pts, o) { return freeSet(id, 'path', pts, o); },
      removePath(id) { return freeDel(id); },
      addObject(id, o) { return freeSet(id, (o && o.kind) || 'dot', null, o); },
      removeObject(id) { return freeDel(id); },
      place(id, km) { const it = model.free && model.free.items.get(String(id)); if (it) { it.pos = km; v.invalidate(); } return api; },
      show(id, on) { const it = model.free && model.free.items.get(String(id)); if (it && it.hidden !== !on) { it.hidden = !on; v.invalidate(); } return api; },
      setSky(o) { freeModel().sky = o ? Object.assign({}, model.free.sky, o) : null; v.invalidate(); return api; },
      dispose,
      _view: v,
    };
    const pendingStates = [];
    function freeModel() {
      if (!model.free) { model.free = { items: new Map(), sky: null, ver: 0 }; needMods(['free']).then(sync, () => { /* free.js missing: nothing drawn */ }); }
      return model.free;
    }
    function freeSet(id, kind, data, o) {
      const F = freeModel(), key = String(id), old = F.items.get(key);
      F.items.set(key, { id: key, kind, data, o: Object.assign({}, o || {}), v: ++F.ver, pos: old ? old.pos : null, hidden: old ? old.hidden : false });
      sync(); return api;
    }
    function freeDel(id) { if (model.free && model.free.items.delete(String(id))) sync(); return api; }
    const defCache = new Map();
    /** Overlays of the page laid on the scene ([data-scene-avoid] next to it, e.g. the Player's title and panel):
     *  labels keep clear of them. Measured at most once a second, and after a resize. */
    let avoidAt = -1e9, avoidList = [];
    function avoidRects(t) {
      if (t - avoidAt < 1000) return avoidList;
      avoidAt = t;
      const scope = el.parentNode;
      if (!scope || !scope.querySelectorAll) { avoidList = []; return avoidList; }
      const r0 = layer.getBoundingClientRect();
      avoidList = [...scope.querySelectorAll('[data-scene-avoid]')].filter(n => !el.contains(n)).map(n => n.getBoundingClientRect())
        .filter(r => r.width > 0 && r.height > 0).map(r => ({ x0: r.left - r0.left, y0: r.top - r0.top, x1: r.right - r0.left, y1: r.bottom - r0.top }));
      return avoidList;
    }
    const satModelNow = () => (v.backend && v.backend.satModel) || null;
    const satHandle = {
      get model() { return satModelNow(); },
      get parts() { const m = satModelNow(); return m && m.parts ? m.parts : []; },
      get sections() { const m = satModelNow(); return m && m.sections ? m.sections : []; },
      get state() { const m = satModelNow(); return m && m.state ? m.state : null; },
      // the model's own spring is set at once (its state reads the target right away), the frame keeps it in step
      setWings(k) { if (model.sat) model.sat.opts.wings = +k; const m = satModelNow(); if (m && m.setWings && m.lastWi !== +k) { m.lastWi = +k; m.setWings(+k); } v.invalidate(); return satHandle; },
      setExplode(k) { if (model.sat) model.sat.opts.explode = +k; const m = satModelNow(); if (m && m.setExplode && m.lastEx !== +k) { m.lastEx = +k; m.setExplode(+k, { instant: reducedNow() }); } refitObject(); v.invalidate(); return satHandle; },
      setAntennas(k) { if (model.sat) model.sat.opts.antennas = +k; const m = satModelNow(); if (m && m.setAntennas) m.setAntennas(+k); v.invalidate(); return satHandle; },
      highlight(id) { const m = satModelNow(); if (m && m.highlight) m.highlight(id || null); v.invalidate(); return satHandle; },
      focus(id) {
        const m = satModelNow(); if (!m || !m.focus) return null;
        let r = null; try { r = m.focus(id || null); } catch (e) { r = null; }
        v.invalidate();
        return r && r.center ? { center: [r.center.x, r.center.y, r.center.z], radius: r.radius } : null;
      },
      anchor(id) { const m = satModelNow(), b = v.backend; if (!m || !m.anchor) return null; const w = m.anchor(id, null, b && b.camera ? b.camera.position : undefined); return w ? [w.x, w.y, w.z] : null; },
    };
    /** Object view: camera distance that shows the whole model (as it will be once its springs have arrived). */
    function objectDist() {
      const m = satModelNow();
      if (!m || !m.bounds) return opts.view && opts.view.dist || 5;
      let r = 0.8;
      try { const THREE = window.THREE, b = m.bounds(new THREE.Box3(), true, { core: true }); if (!b.isEmpty()) r = b.getSize(new THREE.Vector3()).length() / 2; } catch (e) { /* keep r */ }
      return fitDist(Math.max(0.3, r * (opts.pad || 1.08)));
    }
    function refitObject() {
      if (!objectMode || !v.cam || !v.autoFit) return;
      // after the next frame, once the core has handed the new targets to the model's springs
      setTimeout(() => { if (!disposed && v.cam && v.autoFit) v.cam.flyTo({ dist: objectDist() }, { ms: reducedNow() ? 0 : 520, keepFollow: true }); v.invalidate(); }, 60);
    }

    /** Name of an orbit when the caller gave no label: the mission's title, never the raw id when it can be found. */
    function nameOf(id) {
      const list = window.GL_MISSIONS && GL_MISSIONS.missions, m = list && list.find(x => x.id === id);
      return m ? (m.short || m.title || id) : id;
    }
    function setLabelFor(id, e) {
      if (!v.labels) return;
      const st = e.opts.status || 'imagined';
      const text = e.opts.label || e.opts.title || nameOf(id);
      const title = e.opts.title || text;
      v.labels.set('sat:' + id, { text, title, kind: 'sat', id, status: st, pickable: true, world: () => v.backend && v.backend.satWorld(id), offset: [12, -26], cls: 'is-sat', keep: true, mode: e.opts.labelMode === 'hover' ? 'hover' : 'always', main: e.opts.labelMode === 'main', priority: e.opts.labelMode === 'hover' ? 40 : 60 });
      v.labels.items.get('sat:' + id).el.setAttribute('aria-label', title + ', ' + (STATUS_LABEL[st] || st) + '. Ouvrir la fiche.');
    }
    function setStationLabel(s) {
      const w = NS.orbit.llToThree(s.lat, s.lon, 1.002);
      v.labels.set('st:' + s.id, { text: s.label || s.id, kind: 'station', id: s.id, pickable: true, world: () => w, offset: [10, 8], cls: 'is-station' });
    }
    function sync() { if (v.backend) v.backend.sync(); v.invalidate(); }

    // events from the stage
    let down = null, lastMove = null, pendingHover = null;
    function pickAt(x, y) {
      if (!v.backend) return null;
      if (v.backend.pickPart) { const p = v.backend.pickPart(x, y); if (p) return { kind: 'part', id: p.id, section: p.section }; }
      let best = null, bestD = 1e9;
      v.backend.pickables().forEach(p => {
        if (p.world) { const s = v.backend.project(p.world); if (!s.front) return; const d = Math.hypot(s.x - x, s.y - y) - (p.kind === 'sat' ? 4 : 0); if (d < (p.r || 10) && d < bestD) { bestD = d; best = p; } }
        else if (p.poly) {
          let prev = null;
          for (let i = 0; i < p.poly.length; i += 6) {
            const s = v.backend.project([p.poly[i], p.poly[i + 1], p.poly[i + 2]]);
            if (s.front && prev) { const d = segDist(x, y, prev, s); if (d < (p.r || 7) && d + 2 < bestD) { bestD = d + 2; best = p; } }
            prev = s.front ? s : null;
          }
        }
      });
      return best ? { kind: best.kind, id: best.kind === 'sat' ? (best.orbit || best.id) : best.id, sat: best.kind === 'sat' ? best.id : undefined } : null;
    }
    function segDist(x, y, a, b) { const dx = b.x - a.x, dy = b.y - a.y, l = dx * dx + dy * dy; const t = l ? Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / l)) : 0; return Math.hypot(a.x + t * dx - x, a.y + t * dy - y); }
    function setHover(h) {
      const k = h ? h.kind : null, id = h ? h.id : null;
      if (k === hover.kind && id === hover.id) return;
      hover.kind = k; hover.id = id;
      stage.style.cursor = k ? 'pointer' : (down ? 'grabbing' : 'grab');
      if (v.labels) v.labels.hover(k === 'orbit' ? 'sat' : k, id);
      if (v.backend && v.backend.highlightPart) v.backend.highlightPart(k === 'part' ? id : null);
      v.invalidate();
    }
    const local = e => { const r = stage.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    stage.addEventListener('pointerdown', e => {
      if (e.button !== 0) return;
      const p = local(e); down = { x: p.x, y: p.y, t: performance.now(), moved: false, id: e.pointerId, touch: e.pointerType === 'touch' }; lastMove = { x: p.x, y: p.y, t: down.t, vx: 0, vy: 0 };
      if (v.cam) v.cam.stop();
    });
    stage.addEventListener('pointermove', e => {
      const p = local(e);
      if (down && e.pointerId === down.id) {
        if (!down.moved && down.touch && Math.hypot(p.x - down.x, p.y - down.y) > 4 && Math.abs(p.y - down.y) > Math.abs(p.x - down.x) && getComputedStyle(stage).touchAction === 'pan-y') { down = null; return; } // a vertical swipe: the page scrolls, the Earth does not twitch
        if (!down.moved && Math.hypot(p.x - down.x, p.y - down.y) > 4) { down.moved = true; try { stage.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ } stage.style.cursor = 'grabbing'; }
        if (down.moved && v.cam) {
          const now = performance.now(), dtm = Math.max(1, now - lastMove.t);
          v.cam.drag(p.x - lastMove.x, p.y - lastMove.y, v.h);
          lastMove = { x: p.x, y: p.y, t: now, vx: (p.x - lastMove.x) / dtm, vy: (p.y - lastMove.y) / dtm };
          v.invalidate();
        }
        return;
      }
      pendingHover = p; v.invalidate();
    });
    const endDrag = e => {
      if (!down || (e && e.pointerId !== down.id)) return;
      const p = e ? local(e) : null;
      if (!down.moved && p && e.type === 'pointerup') { const h = pickAt(p.x, p.y); if (h) emit('pick', h); }
      else if (down.moved && v.cam && performance.now() - lastMove.t < 80) v.cam.release(lastMove.vx, lastMove.vy, v.h, reducedNow());
      down = null; stage.style.cursor = hover.kind ? 'pointer' : 'grab'; v.invalidate();
    };
    stage.addEventListener('pointerup', endDrag);
    stage.addEventListener('pointercancel', endDrag);
    stage.addEventListener('pointerleave', () => { if (!down) { pendingHover = null; setHover(null); } });
    stage.addEventListener('wheel', e => { if (!opts.zoom || !v.cam) return; e.preventDefault(); v.autoFit = false; v.cam.zoom(Math.exp(e.deltaY * 0.0012)); v.invalidate(); }, { passive: false });
    stage.addEventListener('keydown', e => {
      if (!v.cam || e.ctrlKey || e.metaKey || e.altKey) return;
      const k = e.key, step = 6;
      if (k === 'ArrowLeft') v.cam.drag(-step / v.cam.view.dist * 30, 0, 600);
      else if (k === 'ArrowRight') v.cam.drag(step / v.cam.view.dist * 30, 0, 600);
      else if (k === 'ArrowUp') v.cam.drag(0, -step / v.cam.view.dist * 30, 600);
      else if (k === 'ArrowDown') v.cam.drag(0, step / v.cam.view.dist * 30, 600);
      else if (opts.zoom && (k === '+' || k === '=')) { v.autoFit = false; v.cam.zoom(0.9); }
      else if (opts.zoom && (k === '-' || k === '_')) { v.autoFit = false; v.cam.zoom(1.1); }
      else return;
      e.preventDefault(); v.invalidate();
    });

    // size and visibility
    function measure() {
      const r = el.getBoundingClientRect(); const w = Math.max(1, Math.round(r.width)), h = Math.max(1, Math.round(r.height));
      if (w !== v.w || h !== v.h) { v.w = w; v.h = h; avoidAt = -1e9; if (v.autoFit && v.cam) v.cam.view.dist = objectMode ? objectDist() : fitDist(); if (v.backend) v.backend.setSize(w, h, v.q.settings.pr); v.invalidate(); }
    }
    const ro = 'ResizeObserver' in window ? new ResizeObserver(measure) : null; if (ro) ro.observe(el);
    const io = 'IntersectionObserver' in window ? new IntersectionObserver(es => { onScreen = es[es.length - 1].isIntersecting; v.updateActive(); }) : null; if (io) io.observe(el);
    const offMotion = window.GLMotion && GLMotion.onChange ? GLMotion.onChange(() => v.invalidate()) : null;

    function applyQuality() {
      const s = v.q.settings;
      if (s.fallback && v.backend && v.backend.kind === '3d') { v.toFallback('slow'); return; }
      if (v.backend) { v.backend.setSize(v.w, v.h, s.pr); if (v.backend.earth && v.backend.earth.applyQuality) v.backend.earth.applyQuality(); }
      el.dataset.quality = s.level >= 3 ? 'low' : 'high';
      v.invalidate();
    }

    // per-frame step, called by the global loop
    v.step = (t, dt) => {
      if (disposed || !v.backend) return false;
      const red = reducedNow();
      let animating = false;
      // a spring of the models (CubeSat wings, antennas, explode, ground rotator) moved on the last frame: draw again
      if (v.moving) { v.dirty = true; animating = true; }
      if (clock) { const n = +clock.now(); if (n !== time) { time = n; v.dirty = true; } if (clock.playing) animating = true; }
      else if (rate && !red) { time += dt * rate; v.dirty = true; animating = true; }
      if (v.states.busy(t)) { v.dirty = true; animating = true; }
      if (v.cam.step(t, dt)) { v.dirty = true; animating = true; }
      hoverAnim.forEach((k, id) => { const target = hover.kind && (hover.id === id) ? 1 : 0; const nk = red ? target : k + (target - k) * Math.min(1, dt / 50); if (Math.abs(nk - target) < 0.01) { if (target) hoverAnim.set(id, 1); else hoverAnim.delete(id); } else { hoverAnim.set(id, nk); animating = true; } v.dirty = true; });
      if (hover.kind && (hover.kind === 'orbit' || hover.kind === 'sat') && !hoverAnim.has(hover.id)) { hoverAnim.set(hover.id, 0); animating = true; }
      if (!v.dirty && !animating) return false;
      const fps = v.q.settings.fps;
      if (fps < 60 && v.lastRender && t - v.lastRender < 1000 / fps - 3) return true;
      // cleared BEFORE drawing: an invalidate() from a 'frame' listener or a model asks for the next image
      v.dirty = false;
      const P = v.states.sample(t);
      v.cam.distMul = P.camDist;
      v.moving = !!v.backend.frame(time, P, dt);
      if (v.moving) animating = true;
      v.backend.applyCamera(v.cam);
      v.backend.render();
      if (v.labels) v.labels.update(v.backend.project, avoidRects(t), v.backend.earthDisk ? v.backend.earthDisk() : null);
      if (pendingHover && !down) { const p = pendingHover; pendingHover = null; setHover(pickAt(p.x, p.y)); }
      emit('frame', { time, t });
      if (v.lastRender && animating && v.q.sample(t - v.lastRender)) applyQuality();
      v.lastRender = animating ? t : 0;
      if (still && !still.dataset.gone) { still.dataset.gone = '1'; el.classList.add('is-live'); }
      return animating || v.dirty;
    };

    v.toFallback = reason => {
      if (disposed || (v.backend && v.backend.kind === '2d')) return;
      if (v.backend) { v.backend.dispose(); v.backend = null; }
      el.dataset.fallback = reason || '2d';
      el.classList.remove('is-3d');
      start2d();
    };
    /** After a lost context comes back: the 2D stand-in leaves, the 3D is rebuilt from the model (same state, camera, labels). */
    v.restore3d = () => {
      if (disposed || el.dataset.fallback !== 'contextlost') return;
      if (!v.backend) { v.pendingRestore = true; return; }   // the 2D stand-in is still loading: restore when it is there
      if (v.backend.kind !== '2d' || !shared || shared.lost) return;
      v.pendingRestore = false;
      const old = v.backend; v.backend = null;
      try {
        v.backend = Backend3D(v);
        old.dispose();
        el.classList.remove('is-2d'); delete el.dataset.fallback;
        measure(); v.backend.setSize(v.w, v.h, v.q.settings.pr);
        el.classList.add('is-3d');
        sync(); v.invalidate();
        emit('ready', { kind: '3d', restored: true });
      } catch (err) {
        if (v.backend && v.backend !== old) { try { v.backend.dispose(); } catch (e) { /* already gone */ } }
        v.backend = old;   // keep the 2D view
      }
    };
    /** Distance that shows the whole Earth, its low orbits and the air, with a margin, whatever the frame's shape. */
    function fitDist(R) {
      const vf = 18 * Math.PI / 180, asp = v.w > 0 && v.h > 0 ? v.w / v.h : 16 / 9, a = Math.min(vf, Math.atan(Math.tan(vf) * asp)) * 0.82;
      return Math.min(opts.maxDist || 12, (R || 1.16) / Math.sin(a));
    }
    /** Default longitude: Dakar, turned toward the Sun by up to 55°, so the day side or the terminator is always in view. */
    function dayLeaningLon() {
      const sub = NS.orbit.subSolar(time).lon, d = ((sub + 17.45 + 540) % 360) - 180;
      return -17.45 + Math.sign(d) * Math.min(Math.abs(d), 55);
    }
    function startCommon() {
      v.q = v.q || NS.quality.create(opts.quality, env());
      if (!v.cam) {
        const iv = opts.view || {};
        v.autoFit = !iv.dist;
        if (objectMode) v.cam = NS.camera.create({ lat: iv.lat != null ? iv.lat : 20, lon: iv.lon != null ? iv.lon : 38, dist: iv.dist || 5, shiftX: iv.shiftX || 0, shiftY: iv.shiftY || 0, min: opts.minDist || 0.6, max: opts.maxDist || 40 });
        else v.cam = NS.camera.create({ lat: iv.lat != null ? iv.lat : 16, lon: iv.lon != null ? iv.lon : dayLeaningLon(), dist: iv.dist || fitDist(), shiftX: iv.shiftX || 0, shiftY: iv.shiftY || 0, min: opts.minDist, max: opts.maxDist });
      }
      if (!v.states) {
        v.states = NS.states.controller({ machine: window.GLState, now: () => performance.now(), reduced: reducedNow });
        pendingStates.forEach(([n, p]) => v.states.define(n, p));
        v.states.go(stateName, { ms: 0 });
        v.states.machine && v.states.machine.on(ch => emit('state', { from: ch.from, to: ch.to, caption: (NS.states.resolve(ch.to) || {}).caption || '' }));
      }
      if (!v.labels) {
        v.labels = NS.labels.create(layer, { onPick: (kind, id) => emit('pick', { kind, id }), onHover: (kind, id) => setHover(kind ? { kind, id } : null) });
        model.orbits.forEach((e, id) => setLabelFor(id, e));
        model.stations.forEach(setStationLabel);
        if (model.earth.senegal !== false && model.earth.dakar !== false) v.labels.set('dakar', { text: 'Dakar', kind: 'place', id: 'dakar', world: () => (model.earth.visible === false || model.stations.some(s => Math.abs(s.lat - 14.69) < 0.4 && Math.abs(s.lon + 17.45) < 0.4) ? null : NS.orbit.llToThree(14.6928, -17.4467, 1.002)), offset: [9, -20], cls: 'is-place' });
      }
    }
    function start2d() {
      return needMods(NEED_2D).then(() => needTex('day1k')).then(() => {
        if (disposed) return;
        startCommon();
        v.backend = NS.fallback2d.create(v);
        v.backend.setSize(v.w, v.h, 1);
        el.classList.add('is-2d');
        sync(); v.invalidate();
        emit('ready', { kind: '2d' });
        if (v.pendingRestore && shared && !shared.lost) v.restore3d();
      });
    }
    function start3d() {
      return Promise.all([needThree(), needMods(NEED_3D)]).then(() => (objectMode && !window.GLSatModel ? loadScript('js/ui/scene3d/sat.js').catch(() => null) : null)).then(() => {
        if (disposed) return;
        startCommon();
        if (v.q.settings.fallback) return start2d();
        if (shared && shared.lost) { el.dataset.fallback = 'contextlost'; return start2d(); }   // restored later (restore3d)
        v.backend = Backend3D(v);
        measure(); v.backend.setSize(v.w, v.h, v.q.settings.pr);
        if (objectMode && v.autoFit) v.cam.view.dist = objectDist();
        el.dataset.quality = v.q.settings.level >= 3 ? 'low' : 'high';
        el.classList.add('is-3d');
        sync(); v.invalidate();
        emit('ready', { kind: '3d' });
      });
    }
    measure();
    views.add(v);
    api.ready = (supported() && !opts.force2d ? start3d() : start2d()).catch(err => {
      if (disposed) return;
      if (v.backend && v.backend.kind === '3d') return;
      el.dataset.fallback = 'error';
      return start2d().catch(() => { el.classList.add('is-failed'); });
    }).then(() => api);

    function dispose() {
      if (disposed) return;
      disposed = true; v.on = false;
      if (ro) ro.disconnect(); if (io) io.disconnect(); if (offMotion) offMotion();
      if (v.cam) v.cam.stop();
      if (v.backend) { v.backend.dispose(); v.backend = null; }
      if (v.labels) v.labels.dispose();
      [stage, layer, still].forEach(n => n && n.remove());
      el.classList.remove('gl-scene', 'is-live', 'is-3d', 'is-2d');
      views.delete(v);
      Object.keys(listeners).forEach(k => listeners[k].clear());
    }
    v.toString = () => '[GLScene view]';
    return api;
  }

  window.GLScene = {
    supported, create,
    raanForBeta: (b, inc, date) => NS.orbit.raanForBeta(b, inc, +new Date(date)),
    betaDeg: (raan, inc, date) => NS.orbit.betaDeg(raan, inc, +new Date(date)),
    info() {
      const r = shared && shared.renderer;
      return { contexts: probe && probe.gl ? 1 : 0, views: views.size, memory: r ? Object.assign({}, r.info.memory) : null, programs: r && r.info.programs ? r.info.programs.length : 0 };
    },
    release() { if (views.size || !shared) return false; shared.renderer.dispose(); shared.renderer.forceContextLoss(); shared = null; probe = null; return true; },
    load: needMods, ASSETS, STATUS_LABEL,
  };
})();
