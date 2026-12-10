/* SenSpaceLab v7 — scenes of the simulations (lot G, intégration Z6): a 2D night scene for every page and 3D views on ONE
 * WebGL context per page. No physics here: positions come from the tested engines (core/physics.js, core/kepler.js…).
 *
 * Earth texture: ONE 1k file for the whole site, data/textures-1k.js (window.GL_TEX.day1k, NASA Blue Marble 1024 × 512,
 * shared with GLScene), loaded on demand when a page has not loaded it.
 *
 * 2D (canvas):
 *   GLOrbScene.disc(sizePx, lat0, lon0, flat?) -> canvas | null   real Earth in orthographic view, cached; null until decoded
 *   GLOrbScene.earth(ctx, cx, cy, R, { rot, view: 'pole'|'side', lat0, lon0, dakar, dakarRay, sunAngle })
 *   GLOrbScene.sat(ctx, x, y, s, angle, color, lit) ; GLOrbScene.tag(ctx, x, y, text, color, align)
 *   GLOrbScene.stars(ctx, W, H, seed) ; GLOrbScene.scaleBar(ctx, x, y, px, text) ; GLOrbScene.onReady(fn)
 * 3D (three.js r158, window.THREE, loaded by the page or by GLSimScene.load()):
 *   GLSimScene.supported() -> bool (WebGL; the probe context becomes the page's only renderer)
 *   GLSimScene.load(['sat', 'launcher']) -> Promise   three.js and the models of the common engine (scene3d/sat.js, launcher.js)
 *   const s = GLSimScene.create(host, { label, dist, lat, lon, minDist, maxDist, sun: [x, y, z] })   the Earth view
 *   units: 1 = 1 000 km ; frame: Y = North pole, X = longitude 0 when s.earthAngle = 0 (GLSimScene.geo(lat, lon, hKm, angle))
 *   s.setEarthAngle(rad) ; s.ring(id, rKm, { incDeg, raanDeg, color, dashed, opacity, width })
 *   s.path(id, pointsKm[[x, y, z]…], { color, dashed, opacity, width, capacity }) ; s.sat(id, { color, size }) ; s.dot(id, { color, size })
 *   s.model(id, object3D | GLSatModel instance) ; s.place(id, [x, y, z] km) ; s.label(id, text, { tone, km })
 *   s.sphere(id, rKm, [x, y, z], { color, opacity, wire, shell }) ; s.shadow(id, { lengthKm, sun }) ; s.show(id, bool) ; s.remove(id)
 *   s.setSun([x, y, z]) ; s.offset(px down) ; s.onFrame(fn(dt) -> false when still) ; s.render() ; s.fly({ dist, lat, lon }, ms)
 *   s.pause() ; s.resume() ; s.dispose() (frees geometries, materials, textures; the context stays for the next view)
 *   const st = GLSimScene.stage(host, { label, dist, … })   close-up view without the Earth (the rocket), same renderer
 * Look aligned on the common engine (scene3d/earth.js, stars.js, core.js lines): same Earth shader (terminator, glint,
 * haze, ACES), same atmosphere shell, same deterministic sky and Sun, wide anti-aliased lines dimmed in the shadow.
 * Pauses itself off screen and when the tab is hidden (GLMotion.whenVisible). Reduced motion: camera moves are instant.
 * Frame budget: pixel ratio 1.5, down to 1 when the first 45 frames average more than 30 ms.
 * The common engine (GLScene, contrats §8) does not draw custom paths nor free objects (docs/demandes/v7-G1.md):
 * this view is the bridge until it does. */
(function () {
  'use strict';
  const TAU = Math.PI * 2, D2R = Math.PI / 180;
  const DAKAR = { lat: 14.69, lon: -17.45 };
  const cur = document.currentScript;
  const ASSETS = cur && /js\/sims\/orbite-scene\.js/.test(cur.src || '') ? cur.src.replace(/js\/sims\/orbite-scene\.js.*$/, '') : ((window.GLShell && GLShell.root) || '../') + 'assets/';
  const loads = {};
  function loadScript(rel) {
    if (loads[rel]) return loads[rel];
    loads[rel] = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = ASSETS + rel; s.async = false;
      s.onload = () => resolve(); s.onerror = () => { delete loads[rel]; reject(new Error('GLSimScene: cannot load ' + rel)); };
      document.head.appendChild(s);
    });
    return loads[rel];
  }
  const texURL = () => (window.GL_TEX && window.GL_TEX.day1k) || null;
  function needTex() { return texURL() ? Promise.resolve(texURL()) : loadScript('data/textures-1k.js').then(texURL, () => null); }

  /* ===================================================================== 2D */
  let src = null, img = null;
  const waiters = [];
  function source() {
    if (src) return src;
    if (!texURL()) { needTex().then(u => { if (u) source(); }); return null; }
    if (!img) {
      img = new Image();
      img.onload = () => { waiters.splice(0).forEach(f => f()); window.dispatchEvent(new Event('gl-earth-ready')); };
      img.src = texURL();
    }
    if (!img.complete || !img.naturalWidth) return null;
    const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight;
    const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0);
    src = x.getImageData(0, 0, c.width, c.height);
    return src;
  }
  const cache = new Map();
  const L = (() => { const v = [-0.5, 0.55, 0.67], n = Math.hypot(...v); return v.map(x => x / n); })();
  function disc(size, lat0, lon0, flat) {
    size = Math.max(16, Math.round(size));
    const key = size + '|' + lat0 + '|' + lon0 + (flat ? '|f' : '');
    if (cache.has(key)) return cache.get(key);
    const S = source(); if (!S) return null;
    if (cache.size > 24) cache.clear();
    const sw = S.width, sh = S.height, sd = S.data;
    const out = document.createElement('canvas'); out.width = out.height = size;
    const o = out.getContext('2d'), id = o.createImageData(size, size), d = id.data;
    const sp = Math.sin(lat0 * D2R), cp = Math.cos(lat0 * D2R), l0 = lon0 * D2R;
    for (let y = 0; y < size; y++) {
      const ny = 1 - (y + 0.5) / size * 2;
      for (let x = 0; x < size; x++) {
        const nx = (x + 0.5) / size * 2 - 1, r2 = nx * nx + ny * ny;
        if (r2 > 1) continue;
        const z = Math.sqrt(1 - r2);
        const lat = Math.asin(Math.max(-1, Math.min(1, z * sp + ny * cp)));
        let lon = l0 + Math.atan2(nx, z * cp - ny * sp);
        lon = ((lon + Math.PI) % TAU + TAU) % TAU - Math.PI;
        const u = Math.min(sw - 1, Math.floor((lon / TAU + 0.5) * sw)), v = Math.min(sh - 1, Math.floor((0.5 - lat / Math.PI) * sh));
        const si = (v * sw + u) * 4, di = (y * size + x) * 4;
        const lam = Math.max(0, nx * L[0] + ny * L[1] + z * L[2]);
        const k = flat ? 0.95 : 0.2 + 0.9 * lam, edge = 1 - Math.pow(1 - z, 3) * 0.55;
        d[di] = sd[si] * k * edge; d[di + 1] = sd[si + 1] * k * edge; d[di + 2] = Math.min(255, sd[si + 2] * k * edge + 10 * (1 - z)); d[di + 3] = 255;
      }
    }
    o.putImageData(id, 0, 0);
    o.globalCompositeOperation = 'destination-in'; o.beginPath(); o.arc(size / 2, size / 2, size / 2 - 0.5, 0, TAU); o.fill();
    cache.set(key, out);
    return out;
  }
  const C = () => (window.GLSim && window.GLSim.colors ? window.GLSim.colors() : { night: '#0A0D14', night2: '#121722', line: '#2A3446', text: '#ECEAE4', text2: '#A7ADB8', mine: '#F4917A', accent: '#7FB2FF', sun: '#FFC629' });

  /** Earth seen from above the North pole ('pole', default) or from the side ('side', centred on lat0 / lon0). */
  function earth(ctx, cx, cy, R, o = {}) {
    const col = C(), rot = o.rot || 0, dpr = Math.min(window.devicePixelRatio || 1, 2);
    // thin limb (physical rendering: the only gradient allowed)
    const g = ctx.createRadialGradient(cx, cy, R * 0.98, cx, cy, R * 1.06);
    g.addColorStop(0, 'rgba(111,211,232,.28)'); g.addColorStop(1, 'rgba(111,211,232,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, R * 1.06, 0, TAU); ctx.fill();
    const side = o.view === 'side';
    const im = side ? disc(2 * R * dpr, o.lat0 == null ? 10 : o.lat0, o.lon0 == null ? -17 : o.lon0) : disc(2 * R * dpr, 90, -17.45, true);
    if (im) {
      ctx.save(); ctx.translate(cx, cy); if (!side) ctx.rotate(-(rot + Math.PI / 2)); ctx.drawImage(im, -R, -R, 2 * R, 2 * R); ctx.restore();
    } else {
      ctx.fillStyle = '#1B3557'; ctx.beginPath(); ctx.arc(cx, cy, R, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(236,234,228,.14)'; ctx.lineWidth = 1;
      if (!side) for (let m = 0; m < 12; m++) { const a = rot + m * TAU / 12; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + R * Math.cos(a), cy - R * Math.sin(a)); ctx.stroke(); }
      for (const lat of [30, 60]) { ctx.beginPath(); ctx.arc(cx, cy, R * Math.cos(lat * D2R), 0, TAU); ctx.stroke(); }
      source();
    }
    if (o.sunAngle != null) {
      const a = -o.sunAngle;
      ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, R, 0, TAU); ctx.clip();
      ctx.fillStyle = 'rgba(10,13,20,.62)'; ctx.beginPath(); ctx.arc(cx, cy, R + 1, a + Math.PI / 2, a + Math.PI * 1.5); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
    if (o.dakar && !side) {
      const a = rot, rr = R * Math.cos(DAKAR.lat * D2R);
      const x = cx + rr * Math.cos(a), y = cy - rr * Math.sin(a);
      if (o.dakarRay) { ctx.strokeStyle = 'rgba(236,234,228,.35)'; ctx.setLineDash([3, 5]); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(cx + o.dakarRay * Math.cos(a), cy - o.dakarRay * Math.sin(a)); ctx.stroke(); ctx.setLineDash([]); }
      ctx.fillStyle = col.text; ctx.beginPath(); ctx.arc(x, y, 4, 0, TAU); ctx.fill(); ctx.strokeStyle = col.night; ctx.lineWidth = 1.5; ctx.stroke();
      if (R > 34) { ctx.font = '500 12px "Plex Sans", sans-serif'; ctx.fillStyle = col.text; ctx.textAlign = 'center'; ctx.fillText('Dakar', x, y - 9); }
    }
  }
  function sat(ctx, x, y, s, angle, color, lit = true) {
    const col = C();
    ctx.save(); ctx.translate(x, y); ctx.rotate(-angle);
    ctx.fillStyle = lit ? '#3E6FB0' : '#2A3446'; ctx.strokeStyle = lit ? '#9DB8E0' : '#46506A'; ctx.lineWidth = 1;
    for (const sx of [-2.3, 0.8]) { ctx.fillRect(s * sx, -s * 0.42, s * 1.5, s * 0.84); ctx.strokeRect(s * sx, -s * 0.42, s * 1.5, s * 0.84); }
    ctx.fillStyle = color; ctx.fillRect(-s * 0.7, -s * 0.7, s * 1.4, s * 1.4);
    ctx.strokeStyle = col.night; ctx.lineWidth = 1.2; ctx.strokeRect(-s * 0.7, -s * 0.7, s * 1.4, s * 1.4);
    ctx.restore();
  }
  function tag(ctx, x, y, text, color, align = 'left') {
    const col = C();
    ctx.font = '500 12px "Plex Sans", sans-serif';
    const w = ctx.measureText(text).width + 12, h = 20;
    let x0 = align === 'right' ? x - w : align === 'center' ? x - w / 2 : x;
    x0 = Math.max(4, Math.min(ctx.canvas.clientWidth - w - 4, x0));
    const y0 = Math.max(4, Math.min(ctx.canvas.clientHeight - h - 4, y - h / 2));
    ctx.fillStyle = col.night2; ctx.strokeStyle = color; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.roundRect(x0 + 0.5, y0 + 0.5, w, h, 4); ctx.fill(); ctx.stroke();
    ctx.fillStyle = col.text; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(text, x0 + 6.5, y0 + h / 2 + 1); ctx.textBaseline = 'alphabetic';
  }
  function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function stars(ctx, W, H, seed = 7) {
    const r = rng(seed), n = Math.round(W * H / 2600);
    ctx.save();
    for (let i = 0; i < n; i++) { const a = 0.15 + r() * 0.55; ctx.fillStyle = `rgba(236,234,228,${a.toFixed(2)})`; const s = r() < 0.08 ? 1.6 : 1; ctx.fillRect(r() * W, r() * H, s, s); }
    ctx.restore();
  }
  function scaleBar(ctx, x, y, px, text) {
    const col = C();
    ctx.strokeStyle = col.text2; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + px, y); ctx.moveTo(x + 0.5, y - 4); ctx.lineTo(x + 0.5, y + 4); ctx.moveTo(x + px - 0.5, y - 4); ctx.lineTo(x + px - 0.5, y + 4); ctx.stroke();
    ctx.font = '400 12px "Plex Mono", monospace'; ctx.fillStyle = col.text2; ctx.textAlign = 'right'; ctx.fillText(text, x + px, y - 8);
  }
  window.GLOrbScene = { disc, earth, sat, tag, stars, scaleBar, rng, TAU, DAKAR, onReady: fn => { if (src || (img && img.complete && img.naturalWidth)) fn(); else { waiters.push(fn); source(); } } };

  /* ===================================================================== 3D */
  const U = 1000; // km per unit
  const RE = 6378.137;
  function geo(lat, lon, hKm = 0, angle = 0) {
    const r = (RE + hKm), la = lat * D2R, lo = lon * D2R + angle;
    return [r * Math.cos(la) * Math.cos(lo), r * Math.sin(la), -r * Math.cos(la) * Math.sin(lo)];
  }
  /** Point of a circular orbit: inclination about the X axis, ascending node rotated about Y, angle u along the orbit. */
  function orbitPoint(rKm, u, incDeg = 0, raanDeg = 0) {
    const i = incDeg * D2R, O = raanDeg * D2R;
    const x0 = rKm * Math.cos(u), y0 = 0, z0 = -rKm * Math.sin(u);
    const y1 = -z0 * Math.sin(i) + y0 * Math.cos(i), z1 = z0 * Math.cos(i) + y0 * Math.sin(i);
    return [x0 * Math.cos(O) + z1 * Math.sin(O), y1, -x0 * Math.sin(O) + z1 * Math.cos(O)];
  }
  const reduced = () => (window.GLMotion && GLMotion.reduced ? GLMotion.reduced() : false) || document.documentElement.dataset.motion === 'reduced';

  /* ---- loading on demand (classic scripts, works over file://) */
  const MODS = { three: 'vendor/three.min.js', spring: 'js/core/spring.js', sat: 'js/ui/scene3d/sat.js', launcher: 'js/ui/scene3d/launcher.js' };
  const HAS = { three: () => window.THREE, spring: () => window.GLSpring, sat: () => window.GLSatModel, launcher: () => window.GLLauncherModel };
  /** Loads three.js r158 and the asked models ('sat', 'launcher') once; resolves when they are ready. */
  function load(list) {
    const want = ['three'].concat(list || []);
    if (want.includes('launcher') && !want.includes('sat')) want.splice(1, 0, 'sat');
    if (want.includes('sat')) want.splice(1, 0, 'spring');
    return want.reduce((p, k) => p.then(() => (HAS[k] && HAS[k]() ? null : loadScript(MODS[k]))), Promise.resolve()).then(() => window.THREE);
  }

  /* ---- one WebGL context per page: the probe context becomes the renderer of every view */
  let probe = null, shared = null, live = null;
  function supported() {
    if (probe) return !!probe.gl;
    probe = { gl: null, canvas: null };
    if (/[?&]webgl=0\b/.test(location.search)) return false;
    try {
      const c = document.createElement('canvas');
      const attrs = { alpha: false, antialias: true, depth: true, stencil: false, premultipliedAlpha: true, preserveDrawingBuffer: false, powerPreference: 'high-performance' };
      const gl = c.getContext('webgl2', attrs) || c.getContext('webgl', attrs);
      if (gl) { probe.gl = gl; probe.canvas = c; }
    } catch (e) { /* no WebGL: the pages keep their 2D view */ }
    return !!probe.gl;
  }
  function renderer() {
    if (shared) return shared;
    const T = window.THREE;
    const r = new T.WebGLRenderer({ canvas: probe.canvas, context: probe.gl });
    r.outputColorSpace = T.SRGBColorSpace;
    r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = 1;
    probe.canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); if (live && live.onLost) live.onLost(); });
    shared = { renderer: r, canvas: probe.canvas, pr: Math.min(window.devicePixelRatio || 1, 1.5) };
    return shared;
  }
  function disposeTree(obj) {
    obj.traverse(o => {
      if (o.geometry) o.geometry.dispose();
      [].concat(o.material || []).forEach(m => {
        Object.keys(m).forEach(k => { const v = m[k]; if (v && v.isTexture) v.dispose(); });
        if (m.uniforms) Object.values(m.uniforms).forEach(u => { if (u && u.value && u.value.isTexture) u.value.dispose(); });
        m.dispose();
      });
    });
  }

  /* ---- shaders shared with the common engine's look (scene3d/earth.js, stars.js, core.js lines): same sky, same Earth */
  const ACES = 'vec3 aces(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }\n';
  const VERT = 'varying vec3 vN; varying vec3 vW; varying vec2 vUv; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }';
  const EARTH_FRAG = ACES + `
    uniform sampler2D dayMap; uniform float hasDay; uniform vec3 sunDir; uniform float exposure;
    varying vec3 vN; varying vec3 vW; varying vec2 vUv;
    void main() {
      vec3 n = normalize(vN), v = normalize(cameraPosition - vW);
      float ndl = dot(n, sunDir), lit = smoothstep(-0.07, 0.09, ndl);
      vec3 day = hasDay > 0.5 ? texture2D(dayMap, vUv).rgb : vec3(0.02, 0.06, 0.13);
      float water = clamp((day.b - max(day.r, day.g) * 0.9) * 45.0, 0.0, 1.0) * (1.0 - smoothstep(0.05, 0.16, day.r + day.g));
      vec3 sunCol = mix(vec3(1.0, 0.50, 0.26), vec3(1.0, 0.97, 0.93), smoothstep(-0.02, 0.28, ndl));
      vec3 col = day * sunCol * (pow(max(ndl, 0.0), 0.8) * 1.32 + 0.012 * lit);
      vec3 h = normalize(sunDir + v); float nh = max(dot(n, h), 0.0);
      float glint = pow(nh, 600.0) * 0.008 + pow(nh, 120.0) * 0.003; // oceans a little shiny, never a white spot
      col += vec3(0.95, 0.86, 0.72) * glint * water * lit;
      float night = 1.0 - smoothstep(-0.10, 0.04, ndl);
      col += day * vec3(0.10, 0.13, 0.24) * 0.42 * night;
      float mu = max(dot(n, v), 0.0), fres = pow(1.0 - mu, 3.2), side = smoothstep(-0.22, 0.3, ndl);
      vec3 air = mix(vec3(0.95, 0.42, 0.20), vec3(0.30, 0.56, 1.0), smoothstep(-0.04, 0.32, ndl));
      col = mix(col, air * 0.9, clamp(fres * side * 0.85, 0.0, 1.0));
      col += air * 0.018 * side;
      col += vec3(0.16, 0.26, 0.55) * pow(1.0 - mu, 2.6) * 0.32 * (1.0 - side);
      gl_FragColor = vec4(aces(col * exposure), 1.0);
      #include <colorspace_fragment>
    }`;
  const ATM_FRAG = ACES + `
    uniform vec3 sunDir; uniform float shell; uniform float uR; uniform float opacity;
    varying vec3 vN; varying vec3 vW; varying vec2 vUv;
    void main() {
      vec3 ro = cameraPosition / uR, rd = normalize(vW / uR - ro);
      float tca = -dot(ro, rd); vec3 pc = ro + rd * tca; float b = length(pc);
      float dens = exp(-max(b - 1.0, 0.0) / 0.0105) * (1.0 - smoothstep(shell - 0.012, shell, b));
      vec3 pn = pc / max(b, 1e-4); float sl = dot(pn, sunDir), light = smoothstep(-0.30, 0.22, sl);
      vec3 c = mix(vec3(1.0, 0.42, 0.18), vec3(0.32, 0.58, 1.0), smoothstep(-0.06, 0.32, sl));
      float fw = pow(max(dot(rd, sunDir), 0.0), 10.0) * smoothstep(-0.45, 0.05, sl);
      vec3 col = c * dens * (light * 1.05 + fw * 1.6) + vec3(0.10, 0.17, 0.38) * dens * 0.22 * (1.0 - light);
      gl_FragColor = vec4(aces(col) * opacity, 1.0);
      #include <colorspace_fragment>
    }`;
  const STAR_VERT = 'attribute float size; attribute vec3 tint; attribute float bright; uniform float pr; uniform float fade; varying vec3 vC; varying float vB; void main(){ vC = tint; vB = bright * fade; gl_PointSize = size * pr; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
  const STAR_FRAG = 'varying vec3 vC; varying float vB; void main(){ vec2 d = gl_PointCoord - 0.5; float r = length(d) * 2.0; float a = exp(-r * r * 5.0) * vB; if (a < 0.004) discard; gl_FragColor = vec4(vC * a, a);\n#include <colorspace_fragment>\n}';
  const SUN_FRAG = 'varying vec2 vUv; uniform float k; void main(){ float r = length(vUv - 0.5) * 2.0; float core = smoothstep(0.075, 0.06, r); float glare = exp(-r * 7.0) * 0.55 + exp(-r * 22.0) * 0.6; float a = clamp(core + glare, 0.0, 1.0) * k; vec3 c = mix(vec3(1.0, 0.86, 0.55), vec3(1.0, 0.99, 0.95), core); gl_FragColor = vec4(c * a, a);\n#include <colorspace_fragment>\n}';
  const LINE_VERT = `
    attribute vec3 prev; attribute vec3 next; attribute float side; attribute float along;
    uniform vec2 resolution; uniform float width; uniform float pr; uniform vec3 sunDir; uniform float shadowOn; uniform float uR;
    varying float vSide; varying float vDash; varying float vShadow; varying float vW;
    void main() {
      mat4 mvp = projectionMatrix * modelViewMatrix;
      vec4 c = mvp * vec4(position, 1.0), a = mvp * vec4(prev, 1.0), b = mvp * vec4(next, 1.0);
      if (c.w <= 0.001) { gl_Position = vec4(0.0, 0.0, 2.0, 1.0); return; }
      vec2 asp = vec2(resolution.x / resolution.y, 1.0);
      vec2 sc = c.xy / c.w * asp, sa = a.w > 0.001 ? a.xy / a.w * asp : sc, sb = b.w > 0.001 ? b.xy / b.w * asp : sc;
      vec2 d1 = sc - sa, d2 = sb - sc; float l1 = length(d1), l2 = length(d2);
      vec2 dir = vec2(1.0, 0.0);
      if (l1 > 1e-7 && l2 > 1e-7) { vec2 s = d1 / l1 + d2 / l2; dir = length(s) > 1e-4 ? normalize(s) : d2 / l2; }
      else if (l2 > 1e-7) dir = d2 / l2; else if (l1 > 1e-7) dir = d1 / l1;
      vec2 nrm = vec2(-dir.y, dir.x); float miter = 1.0;
      if (l1 > 1e-7 && l2 > 1e-7) { vec2 n1 = vec2(-d1.y, d1.x) / l1; miter = clamp(1.0 / max(dot(nrm, n1), 0.3), 1.0, 2.5); }
      float wpx = width * pr + 2.0;
      vec2 off = nrm * side * wpx * miter / resolution.y; off.x /= asp.x;
      c.xy += off * c.w; gl_Position = c;
      vSide = side; vW = wpx; vDash = along * resolution.y * 0.5 * projectionMatrix[1][1] / c.w;
      vec3 wp = (modelMatrix * vec4(position, 1.0)).xyz / uR;
      float ax = dot(wp, sunDir), rr = length(wp - ax * sunDir);
      vShadow = ax < 0.0 ? shadowOn * (1.0 - smoothstep(0.985, 1.0, rr)) : 0.0;
    }`;
  const LINE_FRAG = `
    uniform vec3 color; uniform float opacity; uniform float dashOn; uniform float dashOff; uniform float pr; uniform float width;
    varying float vSide; varying float vDash; varying float vShadow; varying float vW;
    void main() {
      float d = abs(vSide) * vW * 0.5, hw = width * pr * 0.5;
      float a = clamp(hw + 0.5 - d, 0.0, 1.0);
      if (dashOn > 0.0) { float per = (dashOn + dashOff) * pr, p = mod(vDash, per), on = dashOn * pr; a *= smoothstep(0.0, 0.6, p) * (1.0 - smoothstep(on - 0.6, on, p)); }
      a *= opacity * mix(1.0, 0.55, vShadow);
      if (a < 0.004) discard;
      gl_FragColor = vec4(mix(color, color * 0.34 + vec3(0.02, 0.025, 0.05), vShadow), a);
      #include <colorspace_fragment>
    }`;
  const GLOW_FRAG = 'uniform vec3 color; uniform float opacity; varying vec2 vUv; void main(){ float r = length(vUv - 0.5) * 2.0; float a = (exp(-r * r * 9.0) * 0.55 + exp(-r * 30.0) * 0.5) * opacity; if (a < 0.003) discard; gl_FragColor = vec4(color * a, a);\n#include <colorspace_fragment>\n}';
  const QUAD_VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';

  /** Deterministic sky, same law as scene3d/stars.js (galactic band, steep magnitude count, stellar tints). */
  function starPoints(T, uPr, n, R, seed) {
    const r = rng(seed || 686), ra = 192.86 * D2R, de = 27.13 * D2R, gp = [Math.cos(de) * Math.cos(ra), Math.cos(de) * Math.sin(ra), Math.sin(de)];
    const a = [gp[1], -gp[0], 0], al = Math.hypot(a[0], a[1]); a[0] /= al; a[1] /= al;
    const b = [gp[1] * a[2] - gp[2] * a[1], gp[2] * a[0] - gp[0] * a[2], gp[0] * a[1] - gp[1] * a[0]];
    const pos = new Float32Array(n * 3), size = new Float32Array(n), tint = new Float32Array(n * 3), bright = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      let v;
      if (r() < 0.34) { const th = r() * TAU, lat = (r() + r() + r() - 1.5) * 0.22, c = Math.cos(lat), s = Math.sin(lat); v = [0, 1, 2].map(k => c * (Math.cos(th) * a[k] + Math.sin(th) * b[k]) + s * gp[k]); }
      else { const z = r() * 2 - 1, th = r() * TAU, s = Math.sqrt(1 - z * z); v = [s * Math.cos(th), s * Math.sin(th), z]; }
      const mag = 6.5 - 5.6 * Math.pow(r(), 6), t = r(), k = Math.pow(10, -0.4 * (mag - 1.0));
      const col = t < 0.18 ? [0.74, 0.83, 1.0] : t < 0.62 ? [0.95, 0.96, 1.0] : t < 0.86 ? [1.0, 0.94, 0.84] : [1.0, 0.80, 0.62];
      pos[i * 3] = v[0] * R; pos[i * 3 + 1] = v[2] * R; pos[i * 3 + 2] = -v[1] * R;
      size[i] = 1.6 + Math.min(3.2, 5.5 * Math.sqrt(k)); bright[i] = Math.min(1, 0.16 + 1.4 * Math.sqrt(k)); tint.set(col, i * 3);
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('size', new T.BufferAttribute(size, 1));
    g.setAttribute('tint', new T.BufferAttribute(tint, 3)); g.setAttribute('bright', new T.BufferAttribute(bright, 1));
    const fade = { value: 1 };
    const p = new T.Points(g, new T.ShaderMaterial({ uniforms: { pr: uPr, fade }, vertexShader: STAR_VERT, fragmentShader: STAR_FRAG, transparent: true, depthWrite: false, blending: T.AdditiveBlending }));
    p.frustumCulled = false; p.renderOrder = -10; p.userData.fade = fade;
    return p;
  }
  function earthTexture(T, done) {
    return needTex().then(url => new Promise(res => {
      if (!url) { res(null); return; }
      const im = new Image();
      im.onload = () => { const t = new T.Texture(im); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; t.needsUpdate = true; res(t); };
      im.onerror = () => res(null);
      im.src = url;
    })).then(t => { if (done) done(t); return t; });
  }

  /**
   * A view on the page's single renderer: scene, camera on a sphere around a target (drag to turn, wheel or pinch to
   * zoom), render on demand, pause off screen and in a hidden tab, HTML labels, frame budget (pixel ratio 1.5 -> 1 when
   * slow). Used by create() (the Earth) and by close-up scenes (stage(): the rocket).
   */
  function view(host, opt) {
    if (!supported() || !window.THREE) return null;
    if (live) live.dispose();
    const T = window.THREE, col = C(), sh = renderer(), r = sh.renderer, cv = sh.canvas;
    const ac = new AbortController(), sig = { signal: ac.signal };
    cv.className = 'ins-gl'; cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', opt.label || 'Vue en relief'); cv.tabIndex = -1;
    host.appendChild(cv);
    r.setClearColor(new T.Color(opt.clear || col.night), 1);
    r.setPixelRatio(sh.pr);
    const scene = new T.Scene();
    const camera = new T.PerspectiveCamera(opt.fov || 40, 1, opt.near || 0.05, opt.far || 4000);
    const world = new T.Group(); scene.add(world);
    const uPr = { value: sh.pr }, uRes = { value: new T.Vector2(1, 1) };

    const cam = { dist: opt.dist || 30, lat: opt.lat ?? 18, lon: opt.lon ?? -25, target: new T.Vector3() };
    const goal = { dist: cam.dist, lat: cam.lat, lon: cam.lon };
    const lim = { min: opt.minDist || 9, max: opt.maxDist || 160 };
    let fly = null;
    function applyCam() {
      const la = cam.lat * D2R, lo = cam.lon * D2R;
      camera.position.set(cam.target.x + cam.dist * Math.cos(la) * Math.cos(lo), cam.target.y + cam.dist * Math.sin(la), cam.target.z - cam.dist * Math.cos(la) * Math.sin(lo));
      camera.up.set(0, 1, 0); camera.lookAt(cam.target);
    }
    function flyTo(to, ms = 1100) {
      const from = { dist: cam.dist, lat: cam.lat, lon: cam.lon };
      const dest = { dist: to.dist ?? cam.dist, lat: to.lat ?? cam.lat, lon: to.lon ?? cam.lon };
      if (reduced() || !ms) { Object.assign(cam, dest); Object.assign(goal, dest); dirty = true; kick(); return Promise.resolve(); }
      return new Promise(res => { fly = { from, dest, t0: performance.now(), ms, res }; kick(); });
    }
    let drag = null;
    const pts = new Map();
    if (opt.interactive !== false) {
      cv.addEventListener('pointerdown', e => { pts.set(e.pointerId, [e.clientX, e.clientY]); try { cv.setPointerCapture(e.pointerId); } catch (err) { /* */ } drag = { x: e.clientX, y: e.clientY, lat: goal.lat, lon: goal.lon, d0: null }; if (fly) { const f = fly; fly = null; f.res(); } }, sig);
      cv.addEventListener('pointermove', e => {
        if (!drag || !pts.has(e.pointerId)) return;
        pts.set(e.pointerId, [e.clientX, e.clientY]);
        if (pts.size === 2) { const [a, b] = [...pts.values()]; const d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (drag.d0 == null) { drag.d0 = d; drag.dist = goal.dist; } goal.dist = Math.max(lim.min, Math.min(lim.max, drag.dist * drag.d0 / d)); kick(); return; }
        goal.lon = drag.lon - (e.clientX - drag.x) * 0.3; goal.lat = Math.max(opt.minLat ?? -85, Math.min(opt.maxLat ?? 85, drag.lat + (e.clientY - drag.y) * 0.3)); kick();
        if (api.onUser) api.onUser();
      }, sig);
      const up = e => { pts.delete(e.pointerId); if (!pts.size) drag = null; };
      cv.addEventListener('pointerup', up, sig); cv.addEventListener('pointercancel', up, sig);
      cv.addEventListener('wheel', e => { e.preventDefault(); goal.dist = Math.max(lim.min, Math.min(lim.max, goal.dist * Math.exp(e.deltaY * 0.0012))); kick(); if (api.onUser) api.onUser(); }, { passive: false, signal: ac.signal });
    }

    // HTML labels (accessible text lives in the page; these are aria-hidden), hidden behind an occluder sphere
    const labels = new Map();
    const pv = new T.Vector3(), toCam = new T.Vector3();
    function placeLabels(W, H) {
      labels.forEach(l => {
        if (!l.on) { if (!l.el.hidden) l.el.hidden = true; return; }
        let behind = false;
        if (api.occluder) {
          const R0 = api.occluder;
          toCam.copy(camera.position).sub(l.pos); const dLen = toCam.length(); toCam.normalize();
          const b = l.pos.dot(toCam), c = l.pos.lengthSq() - R0 * R0, d2 = b * b - c;
          behind = d2 > 0 && (-b - Math.sqrt(d2)) > 0 && (-b - Math.sqrt(d2)) < dLen;
        }
        pv.copy(l.pos).project(camera);
        if (behind || pv.z > 1) { if (!l.el.hidden) l.el.hidden = true; return; }
        if (l.el.hidden) l.el.hidden = false;
        const x = Math.round((pv.x + 1) / 2 * W + l.dx), y = Math.round((1 - pv.y) / 2 * H + l.dy - 16);
        if (x !== l.x || y !== l.y) { l.x = x; l.y = y; l.el.style.transform = `translate(${x}px, ${y}px)`; }
      });
    }
    function label(id, text, o = {}) {
      let l = labels.get(id);
      if (!l) { const el = document.createElement('span'); el.className = 'ins-label'; el.setAttribute('aria-hidden', 'true'); host.appendChild(el); l = { el, pos: new T.Vector3(), on: true, x: null, y: null }; labels.set(id, l); }
      if (l.text !== text) { l.el.textContent = text; l.text = text; }
      if (o.tone) l.el.dataset.tone = o.tone; else delete l.el.dataset.tone;
      if (o.km) l.pos.set(o.km[0] / U, o.km[1] / U, o.km[2] / U);
      if (o.at) l.pos.copy(o.at);
      l.dx = o.dx ?? 10; l.dy = o.dy ?? -10;
      dirty = true; kick(); return l;
    }
    function unlabel(id) { const l = labels.get(id); if (l) { l.el.remove(); labels.delete(id); } }

    // loop
    const frames = new Set();
    let raf = 0, last = 0, running = true, visible = true, dirty = true, disposed = false, lastW = 0, lastH = 0, box = null, offY = 0;
    const perf = { n: 0, sum: 0, stepped: false };
    function size() {
      if (!box) { const b = host.getBoundingClientRect(); box = [b.width, b.height]; }
      const W = Math.max(1, Math.round(box[0])), H = Math.max(1, Math.round(box[1]));
      if (W !== lastW || H !== lastH || api._offDirty) {
        lastW = W; lastH = H; api._offDirty = false;
        r.setSize(W, H, false); camera.aspect = W / H;
        if (offY) camera.setViewOffset(W, H, 0, -offY, W, H); else camera.clearViewOffset();
        camera.updateProjectionMatrix(); uRes.value.set(W * uPr.value, H * uPr.value); dirty = true;
      }
      return [W, H];
    }
    function tick(now) {
      raf = 0;
      if (disposed || !running || !visible) return;
      const dt = last ? Math.min(0.1, (now - last) / 1000) : 0;
      if (last && !perf.stepped) { perf.n++; perf.sum += now - last; if (perf.n === 45) { if (perf.sum / perf.n > 30 && sh.pr > 1) { sh.pr = 1; uPr.value = 1; r.setPixelRatio(1); lastW = 0; } perf.stepped = true; } }
      last = now;
      let moving = false;
      frames.forEach(f => { if (f(dt, now) !== false) moving = true; });
      if (fly) {
        const k = Math.min(1, (now - fly.t0) / fly.ms), e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
        for (const p of ['dist', 'lat', 'lon']) { goal[p] = cam[p] = fly.from[p] + (fly.dest[p] - fly.from[p]) * e; }
        if (k >= 1) { const f = fly; fly = null; f.res(); }
        moving = true;
      } else {
        for (const p of ['dist', 'lat', 'lon']) { const d = goal[p] - cam[p]; if (Math.abs(d) > 1e-4) { cam[p] += d * (reduced() ? 1 : 0.18); moving = true; } else cam[p] = goal[p]; }
      }
      const [W, H] = size();
      if (moving || dirty) {
        applyCam();
        if (api.beforeRender) api.beforeRender(camera, W, H);
        if (api.renderFn) api.renderFn(r, scene, camera); else r.render(scene, camera);
        placeLabels(W, H); dirty = false;
      }
      if (moving) raf = requestAnimationFrame(tick); else last = 0;
    }
    function kick() { if (!raf && running && visible && !disposed) raf = requestAnimationFrame(tick); }
    const stopVis = window.GLMotion ? GLMotion.whenVisible(host, () => { visible = true; dirty = true; kick(); }, () => { visible = false; }) : null;
    const ro = new ResizeObserver(en => { const c = en[en.length - 1].contentRect; box = [c.width, c.height]; dirty = true; kick(); }); ro.observe(host);
    applyCam();

    const own = [];
    const api = {
      THREE: T, scene, camera, world, renderer: r, canvas: cv, units: U, host, u: { pr: uPr, resolution: uRes },
      camera3: cam, goal, label, unlabel, labels,
      /** Moves the picture down (px > 0) or up (px < 0) without moving the camera: free room for a chart or a panel. */
      offset(px) { offY = Math.round(px || 0); api._offDirty = true; dirty = true; kick(); },
      onFrame(fn) { frames.add(fn); last = 0; kick(); return () => { frames.delete(fn); }; },
      render() { dirty = true; kick(); },
      fly: flyTo,
      own(x) { own.push(x); return x; },
      pause() { running = false; }, resume() { running = true; dirty = true; kick(); },
      get disposed() { return disposed; },
      dispose() {
        if (disposed) return; disposed = true; if (raf) cancelAnimationFrame(raf);
        if (stopVis) stopVis(); ro.disconnect(); ac.abort();
        if (fly) { const f = fly; fly = null; f.res(); }
        if (api.onDispose) api.onDispose();
        labels.forEach(l => l.el.remove()); labels.clear();
        own.forEach(x => { if (x && x.dispose) x.dispose(); });
        disposeTree(scene);
        if (scene.environment && scene.environment.dispose) scene.environment.dispose();
        r.renderLists.dispose();
        cv.remove();
        if (live === api) live = null;
      },
    };
    live = api;
    kick();
    return api;
  }

  /** Close-up scene on the shared renderer (no Earth): the page builds its own content (fusee.js). */
  function stage(host, opt = {}) { return view(host, Object.assign({ near: 0.1, far: 6000, dist: 60, minDist: 20, maxDist: 400 }, opt)); }

  /** The Earth at true scale (1 unit = 1 000 km), lit by the Sun, with its atmosphere, the stars and the Sun. */
  function create(host, opt = {}) {
    const v = view(host, opt);
    if (!v) return null;
    const T = v.THREE, col = C(), world = v.world, scene = v.scene;
    const sunV = new T.Vector3(...(opt.sun || [1, 0.25, 0.6])).normalize();
    const uSun = { value: sunV };
    const sunL = new T.DirectionalLight(0xffffff, 3.2); sunL.position.copy(sunV).multiplyScalar(100); scene.add(sunL);
    const fill = new T.HemisphereLight(0x8aa4d6, 0x0a0d14, 0.35); scene.add(fill);
    v.occluder = RE / U;

    // Earth: unit sphere scaled to its radius, same shader as the common engine (day map, terminator, glint, haze)
    const eu = { dayMap: { value: null }, hasDay: { value: 0 }, sunDir: uSun, exposure: { value: 1 } };
    const earthMesh = new T.Mesh(new T.SphereGeometry(1, 128, 96), new T.ShaderMaterial({ uniforms: eu, vertexShader: VERT, fragmentShader: EARTH_FRAG }));
    earthMesh.scale.setScalar(RE / U); world.add(earthMesh);
    earthTexture(T, t => { if (v.disposed) { if (t) t.dispose(); return; } if (t) { eu.dayMap.value = t; eu.hasDay.value = 1; v.render(); } });
    const SHELL = 1.04;
    const atm = new T.Mesh(new T.SphereGeometry(SHELL * RE / U, 96, 64), new T.ShaderMaterial({ uniforms: { sunDir: uSun, shell: { value: SHELL }, uR: { value: RE / U }, opacity: { value: 1 } }, vertexShader: VERT, fragmentShader: ATM_FRAG, side: T.BackSide, transparent: true, depthWrite: false, blending: T.AdditiveBlending }));
    atm.renderOrder = 2; world.add(atm);
    const stars = starPoints(T, v.u.pr, 1600, 1800, 686); scene.add(stars);
    const sunQ = new T.Mesh(new T.PlaneGeometry(1, 1), new T.ShaderMaterial({ uniforms: { k: { value: 1 } }, vertexShader: QUAD_VERT, fragmentShader: SUN_FRAG, transparent: true, depthWrite: false, blending: T.AdditiveBlending }));
    sunQ.renderOrder = -9; sunQ.frustumCulled = false; scene.add(sunQ);
    v.beforeRender = (camera) => { sunQ.position.copy(sunV).multiplyScalar(1500); sunQ.quaternion.copy(camera.quaternion); sunQ.scale.set(240, 240, 1); };

    const items = new Map();
    const v3 = a => new T.Vector3(a[0] / U, a[1] / U, a[2] / U);
    const colorOf = c => new T.Color(c || col.text);
    function put(id, obj) { remove(id); items.set(id, obj); world.add(obj); v.render(); return obj; }
    function remove(id) {
      const o = items.get(id); if (!o) return;
      world.remove(o); if (o.userData.model) o.userData.model.dispose(); else disposeTree(o);
      items.delete(id); v.render();
    }
    /** Wide anti-aliased line (screen-space ribbon, the common engine's line): dashes in px, dimmer in the Earth's shadow. */
    function ribbon(cap, o) {
      const g = new T.BufferGeometry();
      const A = n => new T.BufferAttribute(new Float32Array(n), n === cap * 6 ? 3 : 1).setUsage(T.DynamicDrawUsage);
      const P = A(cap * 6), PR = A(cap * 6), NX = A(cap * 6), AL = A(cap * 2);
      const SIDE = new Float32Array(cap * 2); for (let i = 0; i < cap; i++) { SIDE[2 * i] = -1; SIDE[2 * i + 1] = 1; }
      g.setAttribute('position', P); g.setAttribute('prev', PR); g.setAttribute('next', NX); g.setAttribute('side', new T.BufferAttribute(SIDE, 1)); g.setAttribute('along', AL);
      const idx = []; for (let i = 0; i < cap - 1; i++) { const a = 2 * i; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
      g.setIndex(idx); g.setDrawRange(0, 0);
      const dash = o.dashed ? (o.dash || [5, 4]) : [0, 0];
      const u = { color: { value: colorOf(o.color) }, opacity: { value: o.opacity ?? 0.95 }, width: { value: o.width || 2 }, dashOn: { value: dash[0] }, dashOff: { value: dash[1] },
        shadowOn: { value: o.shadow === false ? 0 : 1 }, resolution: v.u.resolution, pr: v.u.pr, sunDir: uSun, uR: { value: RE / U } };
      const mesh = new T.Mesh(g, new T.ShaderMaterial({ uniforms: u, vertexShader: LINE_VERT, fragmentShader: LINE_FRAG, transparent: true, depthWrite: false, side: T.DoubleSide }));
      mesh.frustumCulled = false; mesh.renderOrder = 5;
      mesh.userData.cap = cap; mesh.userData.u = u;
      mesh.userData.set = arr => { // arr: flat [x, y, z] in units
        const n = Math.min(cap, (arr.length / 3) | 0);
        if (n < 2) { g.setDrawRange(0, 0); return; }
        const p = P.array, pv = PR.array, nx = NX.array, al = AL.array; let s = 0;
        for (let i = 0; i < n; i++) {
          const x = arr[i * 3], y = arr[i * 3 + 1], z = arr[i * 3 + 2], ip = i > 0 ? i - 1 : -1, inx = i < n - 1 ? i + 1 : -1;
          const px = ip >= 0 ? arr[ip * 3] : 2 * x - arr[3], py = ip >= 0 ? arr[ip * 3 + 1] : 2 * y - arr[4], pz = ip >= 0 ? arr[ip * 3 + 2] : 2 * z - arr[5];
          const qx = inx >= 0 ? arr[inx * 3] : 2 * x - arr[(n - 2) * 3], qy = inx >= 0 ? arr[inx * 3 + 1] : 2 * y - arr[(n - 2) * 3 + 1], qz = inx >= 0 ? arr[inx * 3 + 2] : 2 * z - arr[(n - 2) * 3 + 2];
          if (i > 0) s += Math.hypot(x - arr[ip * 3], y - arr[ip * 3 + 1], z - arr[ip * 3 + 2]);
          for (let k = 0; k < 2; k++) { const j = (2 * i + k) * 3; p[j] = x; p[j + 1] = y; p[j + 2] = z; pv[j] = px; pv[j + 1] = py; pv[j + 2] = pz; nx[j] = qx; nx[j + 1] = qy; nx[j + 2] = qz; al[2 * i + k] = s; }
        }
        P.needsUpdate = PR.needsUpdate = NX.needsUpdate = AL.needsUpdate = true;
        g.setDrawRange(0, (n - 1) * 6);
      };
      return mesh;
    }
    function ring(id, rKm, o = {}) {
      const N = 256, arr = new Float32Array((N + 1) * 3);
      for (let k = 0; k <= N; k++) { const p = orbitPoint(rKm, k / N * TAU, o.incDeg || 0, o.raanDeg || 0); arr[k * 3] = p[0] / U; arr[k * 3 + 1] = p[1] / U; arr[k * 3 + 2] = p[2] / U; }
      const m = ribbon(N + 1, o); m.userData.set(arr);
      return put(id, m);
    }
    function path(id, ptsKm, o = {}) {
      const old = items.get(id);
      const n = ptsKm.length, arr = new Float32Array(n * 3);
      ptsKm.forEach((p, k) => { arr[k * 3] = p[0] / U; arr[k * 3 + 1] = p[1] / U; arr[k * 3 + 2] = p[2] / U; });
      if (old && old.userData.set && old.userData.cap >= n && !!old.userData.dashed === !!o.dashed) {
        old.userData.set(arr); const u = old.userData.u; u.color.value.set(o.color || col.text); u.opacity.value = o.opacity ?? 0.95; if (o.width) u.width.value = o.width;
        v.render(); return old;
      }
      const m = ribbon(Math.max(2, n, o.capacity || 0), o); m.userData.dashed = !!o.dashed; m.userData.set(arr);
      return put(id, m);
    }
    /** Round marker with a soft glow (the size stays readable at every zoom). */
    function dot(id, o = {}) {
      const g = new T.Group(), s = (o.size || 120) / U;
      g.add(new T.Mesh(new T.SphereGeometry(s, 20, 14), new T.MeshBasicMaterial({ color: colorOf(o.color), toneMapped: false })));
      if (o.glow !== false) {
        const q = new T.Mesh(new T.PlaneGeometry(1, 1), new T.ShaderMaterial({ uniforms: { color: { value: colorOf(o.color) }, opacity: { value: 0.9 } }, vertexShader: QUAD_VERT, fragmentShader: GLOW_FRAG, transparent: true, depthWrite: false, blending: T.AdditiveBlending }));
        q.scale.setScalar(s * 7); q.renderOrder = 6; q.onBeforeRender = (rr, sc, camera) => q.quaternion.copy(camera.quaternion); q.userData.billboard = true;
        g.add(q);
      }
      return put(id, g);
    }
    // solar panel texture: cells on a dark substrate (canvas, drawn once per view)
    let panelTex = null;
    function cellTexture() {
      if (panelTex) return panelTex;
      const c = document.createElement('canvas'); c.width = 128; c.height = 64; const x = c.getContext('2d');
      x.fillStyle = '#1b2433'; x.fillRect(0, 0, 128, 64);
      for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) { x.fillStyle = '#23407a'; x.fillRect(3 + i * 31, 3 + j * 30, 28, 27); x.fillStyle = 'rgba(160,190,255,.18)'; for (let k = 0; k < 5; k++) x.fillRect(3 + i * 31, 6 + j * 30 + k * 5, 28, 1); }
      panelTex = v.own(new T.CanvasTexture(c)); panelTex.colorSpace = T.SRGBColorSpace; panelTex.anisotropy = 4;
      return panelTex;
    }
    /** A small satellite drawn far larger than life (said on the page): body, two cell wings, a soft halo in its colour. */
    function sat(id, o = {}) {
      const g = new T.Group(), s = (o.size || 260) / U;
      const bodyM = new T.MeshStandardMaterial({ color: 0xd8d6d0, metalness: 0.6, roughness: 0.35, emissive: colorOf(o.color), emissiveIntensity: 0.28 });
      const body = new T.Mesh(new T.BoxGeometry(s, s, s), bodyM); g.add(body);
      const stripe = new T.Mesh(new T.BoxGeometry(s * 1.02, s * 0.22, s * 1.02), new T.MeshBasicMaterial({ color: colorOf(o.color), toneMapped: false })); g.add(stripe);
      const pm = new T.MeshStandardMaterial({ map: cellTexture(), metalness: 0.3, roughness: 0.4, side: T.DoubleSide, emissive: 0x0c1830, emissiveIntensity: 0.6 });
      for (const sx of [-1, 1]) { const p = new T.Mesh(new T.BoxGeometry(s * 1.7, s * 0.05, s * 0.85), pm); p.position.x = sx * s * 1.42; g.add(p); }
      if (o.glow !== false) {
        const q = new T.Mesh(new T.PlaneGeometry(1, 1), new T.ShaderMaterial({ uniforms: { color: { value: colorOf(o.color) }, opacity: { value: 0.55 } }, vertexShader: QUAD_VERT, fragmentShader: GLOW_FRAG, transparent: true, depthWrite: false, blending: T.AdditiveBlending }));
        q.scale.setScalar(s * 6); q.renderOrder = 6; q.onBeforeRender = (rr, sc, camera) => q.quaternion.copy(camera.quaternion);
        g.add(q);
      }
      return put(id, g);
    }
    /** Any three.js object (or a GLSatModel / GLLauncherModel instance: { group, update, dispose }) placed in the world. */
    function model(id, m) {
      const obj = m.isObject3D ? m : m.group;
      // PBR models of the common engine: build their reflections before the first frame (built during a frame on the
      // shared context, GLSatModel's own environment made the shader validation fail, then the context was lost)
      if (!m.isObject3D && !v.scene.environment && window.GLSatModel && GLSatModel.kit && GLSatModel.kit.environment) {
        try { const rt = v.own(GLSatModel.kit.environment(T, v.renderer, 'space')); v.scene.environment = rt.texture; } catch (e) { /* plain lighting */ }
      }
      if (!m.isObject3D) { obj.userData.model = m; if (m.update) v.onFrame(dt => (items.get(id) === obj ? m.update(dt) : false)); }
      return put(id, obj);
    }
    function sphere(id, rKm, c, o = {}) {
      let m;
      if (o.wire) m = new T.Mesh(new T.SphereGeometry(rKm / U, 48, 32), new T.MeshBasicMaterial({ color: colorOf(o.color), wireframe: true, transparent: true, opacity: o.opacity ?? 0.25, depthWrite: false, toneMapped: false }));
      else if (o.shell) {
        // Fresnel shell: transparent in the middle, its edge drawn (a distance sphere you can see through)
        m = new T.Mesh(new T.SphereGeometry(rKm / U, 96, 64), new T.ShaderMaterial({
          uniforms: { color: { value: colorOf(o.color) }, opacity: { value: o.opacity ?? 0.5 } }, transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending,
          vertexShader: VERT, fragmentShader: 'uniform vec3 color; uniform float opacity; varying vec3 vN; varying vec3 vW; varying vec2 vUv; void main(){ vec3 v = normalize(cameraPosition - vW); float f = pow(1.0 - abs(dot(normalize(vN), v)), 2.2); float a = (0.05 + 0.95 * f) * opacity; gl_FragColor = vec4(color * a, a);\n#include <colorspace_fragment>\n}',
        }));
        m.renderOrder = 4;
      } else m = new T.Mesh(new T.SphereGeometry(rKm / U, 64, 40), new T.MeshBasicMaterial({ color: colorOf(o.color), transparent: true, opacity: o.opacity ?? 0.12, depthWrite: false, side: T.DoubleSide, toneMapped: false }));
      m.position.copy(v3(c || [0, 0, 0])); return put(id, m);
    }
    /** The Earth's shadow: a cylinder of the Earth's radius behind it, darkest on its axis, fading with distance. */
    function shadow(id, o = {}) {
      const len = (o.lengthKm || 20000) / U, rr = RE / U;
      const g = new T.CylinderGeometry(rr * 1.001, rr * 1.001, len, 96, 1, true); g.translate(0, len / 2, 0);
      const m = new T.Mesh(g, new T.ShaderMaterial({
        uniforms: { opacity: { value: o.opacity ?? 0.42 }, len: { value: len } }, transparent: true, depthWrite: false, side: T.DoubleSide,
        vertexShader: 'varying float vY; varying vec3 vN; varying vec3 vW; void main(){ vY = position.y; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }',
        fragmentShader: 'uniform float opacity; uniform float len; varying float vY; varying vec3 vN; varying vec3 vW; void main(){ vec3 v = normalize(cameraPosition - vW); float edge = pow(1.0 - abs(dot(normalize(vN), v)), 1.5); float a = opacity * (0.35 + 0.65 * (1.0 - edge * 0.5)) * (1.0 - smoothstep(0.55, 1.0, vY / len)); gl_FragColor = vec4(0.01, 0.015, 0.03, a); }',
      }));
      m.renderOrder = 3;
      const dir = new T.Vector3(...(o.sun || sunV.toArray())).normalize().negate();
      m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), dir);
      return put(id, m);
    }
    function place(id, km) { const o = items.get(id); if (o) { o.position.set(km[0] / U, km[1] / U, km[2] / U); v.render(); } const l = v.labels.get(id); if (l) l.pos.set(km[0] / U, km[1] / U, km[2] / U); }
    function show(id, on) { const o = items.get(id); if (o) { o.visible = !!on; v.render(); } const l = v.labels.get(id); if (l) l.on = !!on; }
    function setSun(s) { sunV.set(s[0], s[1], s[2]).normalize(); sunL.position.copy(sunV).multiplyScalar(100); v.render(); }
    v.onDispose = () => { items.forEach((o, id) => remove(id)); };

    return Object.assign(v, {
      earth: earthMesh, atmosphere: atm, stars, sunLight: sunL, fillLight: fill, sunDir: sunV,
      get earthAngle() { return earthMesh.rotation.y; },
      setEarthAngle(a) { earthMesh.rotation.y = a; v.render(); },
      ring, path, dot, sat, model, sphere, shadow, place, show, remove, setSun, get: id => items.get(id),
    });
  }
  window.GLSimScene = {
    supported, load, create, stage, geo, orbitPoint, U, RE, DAKAR, disposeTree, starPoints, earthTexture,
    shaders: { VERT, EARTH_FRAG, ATM_FRAG, QUAD_VERT, GLOW_FRAG, SUN_FRAG },
    /** Test hook: contexts, renderer memory and the live view. */
    info() { const r = shared && shared.renderer; return { contexts: probe && probe.gl ? 1 : 0, live: !!live, memory: r ? Object.assign({}, r.info.memory) : null, pr: shared ? shared.pr : null }; },
    get live() { return live; },
  };
})();
