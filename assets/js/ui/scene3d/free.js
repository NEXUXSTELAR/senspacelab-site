/* SenSpaceLab v7 — scene3d/free.js : free paths and free objects of GLScene (finition P1, 4/12/2026).
 * Loaded on demand by core.js the first time a page calls one of these (classic script, works over file://):
 *
 *   scene.setPath(id, pointsKm, { color, tone, width, dash: 'solid'|'dashed'|'dotted', dashed, status, opacity, closed,
 *                                frame: 'earth'|'space', shadow })      a wide anti-aliased line (the orbits' line),
 *                                darker in the Earth's shadow ; pointsKm: [[x, y, z], …] in km, scene axes
 *   scene.removePath(id)
 *   scene.addObject(id, { kind: 'dot'|'sat'|'ring'|'sphere'|'shadow'|'model'|'label', at: [x, y, z] km, frame, label,
 *                         tone, color, opacity, size (km), rKm, incDeg, raanDeg, center, shell, wire, lengthKm, model })
 *   scene.removeObject(id) ; scene.place(id, [x, y, z] km) ; scene.show(id, on)
 *   scene.setSky({ sun: [x, y, z], spin: radians, stars: radians } | null)
 *       a fixed Sun direction (scene axes) instead of the clock's, the Earth turned by `spin` about the pole
 *       (the 'earth' frame turns with it, the 'space' frame stays), the stars turned by `stars`.
 * Scene axes: the Earth-fixed frame of the engine (x toward lat 0 lon 0, y toward the North pole, z toward lon -90°),
 * the same as GLSimScene.geo() ; 1 scene unit = one Earth radius (6 378.137 km). Frame 'earth' (default): fixed on the
 * Earth ; 'space': fixed among the stars when setSky spins the Earth.
 * Labels are the engine's DOM labels (labels.js): readable, out of the way of each other, hidden behind the Earth.
 * dispose(): every geometry, material and texture is freed with the scene.
 */
(function (root) {
  'use strict';
  const NS = root.GLScene3D = root.GLScene3D || {};
  const RE = 6378.137, TAU = Math.PI * 2, D2R = Math.PI / 180;
  const u3 = p => [p[0] / RE, p[1] / RE, p[2] / RE];
  /** Point of a circular orbit (same law as GLSimScene.orbitPoint): inclination about X, node about Y, angle u. */
  function orbitPoint(rKm, u, incDeg = 0, raanDeg = 0) {
    const i = incDeg * D2R, O = raanDeg * D2R;
    const x0 = rKm * Math.cos(u), z0 = -rKm * Math.sin(u);
    const y1 = -z0 * Math.sin(i), z1 = z0 * Math.cos(i);
    return [x0 * Math.cos(O) + z1 * Math.sin(O), y1, -x0 * Math.sin(O) + z1 * Math.cos(O)];
  }
  const rotY = (p, a) => { if (!a) return p; const c = Math.cos(a), s = Math.sin(a); return [p[0] * c + p[2] * s, p[1], -p[0] * s + p[2] * c]; };
  const dashOf = o => o.dash || (o.dashed ? 'dashed' : 'solid');
  // camera-facing glow, billboarded in the vertex shader (right under a turned parent)
  const GLOW_VERT = 'varying vec2 vUv; void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); float s = length(modelMatrix[0].xyz); mv.xy += position.xy * s; gl_Position = projectionMatrix * mv; }';
  const GLOW_FRAG = 'uniform vec3 color; uniform float opacity; varying vec2 vUv; void main(){ float r = length(vUv - 0.5) * 2.0; float a = (exp(-r * r * 9.0) * 0.5 + exp(-r * 30.0) * 0.45) * opacity; if (a < 0.003) discard; gl_FragColor = vec4(color * a, a);\n#include <colorspace_fragment>\n}';

  /** Points of a free item in scene units (flat array) ; rings are sampled. */
  function pointsOf(it) {
    if (it.kind === 'ring') {
      const N = 256, o = it.o, arr = new Float32Array((N + 1) * 3);
      for (let k = 0; k <= N; k++) { const p = orbitPoint(o.rKm || RE + 500, k / N * TAU, o.incDeg || 0, o.raanDeg || 0); arr[k * 3] = p[0] / RE; arr[k * 3 + 1] = p[1] / RE; arr[k * 3 + 2] = p[2] / RE; }
      return arr;
    }
    const pts = typeof it.data === 'function' ? it.data() : (it.data || []);
    const n = pts.length + (it.o.closed && pts.length > 2 ? 1 : 0), arr = new Float32Array(n * 3);
    for (let k = 0; k < n; k++) { const p = pts[k % pts.length]; arr[k * 3] = p[0] / RE; arr[k * 3 + 1] = p[1] / RE; arr[k * 3 + 2] = p[2] / RE; }
    return arr;
  }
  /** Colour of an item: o.color, else its tone ('mine', 'b' | 'accent', 'text2'), else its status, else the text. */
  function colorOf(colors, o) {
    if (o.color) return o.color;
    if (o.tone === 'mine') return colors.mine;
    if (o.tone === 'b' || o.tone === 'accent') return colors.accent;
    if (o.tone === 'text2') return colors.text2;
    if (o.status && colors[o.status]) return colors[o.status];
    return colors.text;
  }
  const isLine = k => k === 'path' || k === 'ring';

  /** World position (scene units, scene axes) of an item's anchor, with the Earth's spin applied to the 'earth' frame. */
  function anchorOf(it, spin) {
    const p = it.pos || it.o.at || (it.kind === 'sphere' && it.o.center) || null;
    if (!p) return null;
    const w = u3(p);
    return it.o.frame === 'space' ? w : rotY(w, spin);
  }

  /** Labels of the free items: the engine's DOM labels (both backends). */
  function syncLabels(view, F, spinOf) {
    const L = view.labels; if (!L) return;
    const want = new Set();
    F.items.forEach((it, id) => {
      const text = it.kind === 'label' ? (it.o.text || it.o.label) : it.o.label;
      if (!text) return;
      const key = 'free:' + id; want.add(key);
      const el = L.set(key, { text: String(text), kind: 'free', id, world: () => (it.hidden ? null : anchorOf(it, spinOf())), offset: it.o.offset || [10, -22], cls: 'is-free' + (it.o.place ? ' is-place' : ''), priority: it.o.priority != null ? it.o.priority : (it.o.place ? 10 : 45) });
      const i = el && el.firstChild;
      if (i && i.style) {
        const tone = it.o.labelColor || (it.o.tone || it.o.color || it.o.status ? colorOf(view.backend && view.backend.ctx ? view.backend.ctx.colors : FALLBACK, it.o) : null);
        i.style.borderTopColor = tone || '';
        i.style.borderTopStyle = it.o.labelDash || (it.o.dashed ? 'dashed' : '');
      }
    });
    [...L.items.keys()].filter(k => k.startsWith('free:') && !want.has(k)).forEach(k => L.remove(k));
  }
  const FALLBACK = { mine: '#F4917A', accent: '#7FB2FF', text: '#ECEAE4', text2: '#A7ADB8', real: '#6FD3E8', announced: '#F0B54A', imagined: '#C59BFF' };

  /* ------------------------------------------------------------------ 3D */
  function build(ctx) {
    const T = ctx.THREE, view = ctx.view;
    const space = new T.Group(); space.name = 'free-space'; ctx.scene.add(space);
    const built = new Map();
    let F = null, skyOn = false, panelTex = null;
    const spin = () => (F && F.sky && F.sky.spin) || 0;
    const parentOf = it => (it.o.frame === 'space' ? space : ctx.world);

    function glow(color, opacity, scale) {
      const q = new T.Mesh(new T.PlaneGeometry(1, 1), new T.ShaderMaterial({ uniforms: { color: { value: new T.Color(color) }, opacity: { value: opacity } }, vertexShader: GLOW_VERT, fragmentShader: GLOW_FRAG, transparent: true, depthWrite: false, blending: T.AdditiveBlending }));
      q.scale.setScalar(scale); q.renderOrder = 6; q.frustumCulled = false;
      return q;
    }
    function cellTexture() {
      if (panelTex) return panelTex;
      const c = document.createElement('canvas'); c.width = 128; c.height = 64; const x = c.getContext('2d');
      x.fillStyle = '#1b2433'; x.fillRect(0, 0, 128, 64);
      for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) { x.fillStyle = '#2a4a8a'; x.fillRect(3 + i * 31, 3 + j * 30, 28, 27); x.fillStyle = 'rgba(170,200,255,.2)'; for (let k = 0; k < 5; k++) x.fillRect(3 + i * 31, 6 + j * 30 + k * 5, 28, 1); }
      panelTex = new T.CanvasTexture(c); panelTex.colorSpace = T.SRGBColorSpace; panelTex.anisotropy = 4;
      return panelTex;
    }
    function make(it) {
      const o = it.o, col = colorOf(ctx.colors, o);
      const b = { kind: it.kind, v: -1, it };
      if (isLine(it.kind)) {
        const arr = pointsOf(it), n = arr.length / 3;
        b.line = ctx.line({ color: col, width: o.width || 2, opacity: o.opacity != null ? o.opacity : 0.95, dash: dashOf(o), capacity: Math.max(2, n, o.capacity || 0), shadow: o.shadow !== false, renderOrder: 5 });
        b.cap = b.line.cap; b.dash = dashOf(o); b.obj = b.line.mesh;
        b.line.setPoints(arr);
      } else if (it.kind === 'dot') {
        const g = new T.Group(), s = (o.size || 120) / RE;
        g.add(new T.Mesh(new T.SphereGeometry(s, 20, 14), new T.MeshBasicMaterial({ color: col })));
        if (o.glow !== false) g.add(glow(col, 0.85, s * 7));
        b.obj = g;
      } else if (it.kind === 'sat') {
        // a small satellite drawn far larger than life (the page says so): body, a band of its colour, two cell wings, a halo
        const g = new T.Group(), s = (o.size || 260) / RE;
        const body = new T.Mesh(new T.BoxGeometry(s, s, s), new T.MeshStandardMaterial({ color: 0xc9c7c0, metalness: 0.55, roughness: 0.4, emissive: new T.Color(col), emissiveIntensity: 0.18 }));
        g.add(body);
        g.add(new T.Mesh(new T.BoxGeometry(s * 1.02, s * 0.22, s * 1.02), new T.MeshBasicMaterial({ color: col })));
        const pm = new T.MeshStandardMaterial({ map: cellTexture(), metalness: 0.3, roughness: 0.45, side: T.DoubleSide, emissive: 0x0a1428, emissiveIntensity: 0.5 });
        for (const sx of [-1, 1]) { const p = new T.Mesh(new T.BoxGeometry(s * 1.7, s * 0.05, s * 0.85), pm); p.position.x = sx * s * 1.42; g.add(p); }
        if (o.glow !== false) g.add(glow(col, 0.5, s * 6));
        b.obj = g;
      } else if (it.kind === 'sphere') {
        const r = (o.rKm || RE) / RE;
        let m;
        if (o.wire) m = new T.Mesh(new T.SphereGeometry(r, 48, 32), new T.MeshBasicMaterial({ color: col, wireframe: true, transparent: true, opacity: o.opacity != null ? o.opacity : 0.25, depthWrite: false }));
        else if (o.shell) {
          m = new T.Mesh(new T.SphereGeometry(r, 96, 64), new T.ShaderMaterial({
            uniforms: { color: { value: new T.Color(col) }, opacity: { value: o.opacity != null ? o.opacity : 0.5 } }, transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending,
            vertexShader: 'varying vec3 vN; varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }',
            fragmentShader: 'uniform vec3 color; uniform float opacity; varying vec3 vN; varying vec3 vW; void main(){ vec3 v = normalize(cameraPosition - vW); float f = pow(1.0 - abs(dot(normalize(vN), v)), 2.2); float a = (0.05 + 0.95 * f) * opacity; gl_FragColor = vec4(color * a, a);\n#include <colorspace_fragment>\n}',
          }));
          m.renderOrder = 4;
        } else m = new T.Mesh(new T.SphereGeometry(r, 64, 40), new T.MeshBasicMaterial({ color: col, transparent: true, opacity: o.opacity != null ? o.opacity : 0.12, depthWrite: false, side: T.DoubleSide }));
        b.obj = m;
      } else if (it.kind === 'shadow') {
        // the Earth's shadow: a dark cylinder of the Earth's radius behind it, fading with distance (never a light fan)
        const len = (o.lengthKm || 20000) / RE;
        const g = new T.CylinderGeometry(1.001, 1.001, len, 96, 1, true); g.translate(0, len / 2, 0);
        const m = new T.Mesh(g, new T.ShaderMaterial({
          uniforms: { opacity: { value: o.opacity != null ? o.opacity : 0.42 }, len: { value: len } }, transparent: true, depthWrite: false, side: T.DoubleSide,
          vertexShader: 'varying float vY; varying vec3 vN; varying vec3 vW; void main(){ vY = position.y; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }',
          fragmentShader: 'uniform float opacity; uniform float len; varying float vY; varying vec3 vN; varying vec3 vW; void main(){ vec3 v = normalize(cameraPosition - vW); float edge = pow(1.0 - abs(dot(normalize(vN), v)), 1.5); float a = opacity * (0.35 + 0.65 * (1.0 - edge * 0.5)) * (1.0 - smoothstep(0.55, 1.0, vY / len)); gl_FragColor = vec4(0.01, 0.015, 0.03, a);\n#include <colorspace_fragment>\n}',
        }));
        m.renderOrder = 3; b.obj = m; b.shadow = true;
      } else if (it.kind === 'model') {
        const mdl = o.model;
        b.model = mdl && !mdl.isObject3D ? mdl : null;
        b.obj = mdl ? (mdl.isObject3D ? mdl : mdl.group) : new T.Group();
        if (o.scaleKm) b.obj.scale.setScalar(o.scaleKm / RE);
      } else b.obj = null;   // label only
      if (b.obj) parentOf(it).add(b.obj);
      b.parent = b.obj ? parentOf(it) : null;
      return b;
    }
    function drop(id) {
      const b = built.get(id); if (!b) return;
      if (b.obj && b.parent) b.parent.remove(b.obj);
      if (b.model) { if (b.model.dispose) b.model.dispose(); }
      else if (b.obj) ctx.disposeTree(b.obj);
      built.delete(id);
    }
    function sync(model) {
      F = model;
      built.forEach((b, id) => {
        const it = F.items.get(id);
        const keep = it && it.kind === b.kind && (it.o.frame === 'space') === (b.parent === space) &&
          (b.v === it.v || (isLine(it.kind) && dashOf(it.o) === b.dash && pointsOf(it).length / 3 <= b.cap) || it.kind === 'label');
        if (!keep) drop(id);
      });
      F.items.forEach((it, id) => {
        let b = built.get(id);
        if (!b) { b = make(it); b.v = it.v; built.set(id, b); }
        else if (b.v !== it.v) {
          b.v = it.v; b.it = it;
          if (b.line) { b.line.setPoints(pointsOf(it)); b.line.set({ color: colorOf(ctx.colors, it.o), opacity: it.o.opacity != null ? it.o.opacity : 0.95, width: it.o.width || 2 }); }
        }
        b.it = it;
      });
      syncLabels(view, F, spin);
      ctx.invalidate();
    }
    const up = new T.Vector3(0, 1, 0), tv = new T.Vector3();
    function frame(ms, P, dt) {
      let moving = false;
      if (!F) return false;
      const sky = F.sky;
      if (sky) {
        skyOn = true;
        if (sky.sun) { const s = sky.sun, l = Math.hypot(s[0], s[1], s[2]) || 1; ctx.u.sunDir.value.set(s[0] / l, s[1] / l, s[2] / l); if (ctx.sunLight) ctx.sunLight.position.set(s[0] / l * 10, s[1] / l * 10, s[2] / l * 10); }
        ctx.world.rotation.y = sky.spin || 0;
        ctx.inertial.rotation.y = sky.stars || 0;
      } else if (skyOn) { skyOn = false; ctx.world.rotation.y = 0; }
      const sd = ctx.u.sunDir.value;
      built.forEach(b => {
        const it = b.it;
        if (!b.obj) return;
        b.obj.visible = !it.hidden;
        const p = it.pos || it.o.at || (it.kind === 'sphere' && it.o.center);
        if (p) b.obj.position.set(p[0] / RE, p[1] / RE, p[2] / RE);
        if (b.shadow) {
          // along the anti-Sun direction, expressed in the parent's frame (the 'earth' frame may be turned)
          tv.set(-sd.x, -sd.y, -sd.z);
          if (b.parent === ctx.world && ctx.world.rotation.y) tv.applyAxisAngle(up, -ctx.world.rotation.y);
          b.obj.quaternion.setFromUnitVectors(up, tv.normalize());
        }
        if (b.model && b.model.update && !it.hidden) { try { if (b.model.update(dt / 1000)) moving = true; } catch (e) { /* model error: keep the frame */ } }
      });
      return moving;
    }
    function dispose() {
      [...built.keys()].forEach(drop);
      if (panelTex) { panelTex.dispose(); panelTex = null; }
      ctx.scene.remove(space);
      if (view.labels) [...view.labels.items.keys()].filter(k => k.startsWith('free:')).forEach(k => view.labels.remove(k));
      ctx.world.rotation.y = 0;
    }
    return { sync, frame, dispose, get size() { return built.size; } };
  }

  /* ------------------------------------------------------------------ 2D (fallback2d.js): simple strokes and dots */
  function draw2d(view, F, h) {
    if (!F) return;
    const spin = (F.sky && F.sky.spin) || 0;
    const colors = Object.assign({}, FALLBACK);
    // the 2D Earth is not turned: the 'space' items turn the other way instead
    const toW = (it, p) => (it.o.frame === 'space' ? rotY(u3(p), -spin) : u3(p));
    F.items.forEach(it => {
      if (it.hidden) return;
      const col = colorOf(colors, it.o);
      if (isLine(it.kind)) {
        const arr = pointsOf(it), w = [];
        for (let i = 0; i < arr.length; i += 3) { const q = it.o.frame === 'space' ? rotY([arr[i], arr[i + 1], arr[i + 2]], -spin) : [arr[i], arr[i + 1], arr[i + 2]]; w.push(q[0], q[1], q[2]); }
        h.poly(w, col, it.o.width || 2, dashOf(it.o), it.o.opacity != null ? it.o.opacity : 0.95, it.o.shadow !== false);
      } else if (it.kind === 'dot' || it.kind === 'sat') {
        const p = it.pos || it.o.at; if (p) h.dot(toW(it, p), col, it.kind === 'sat' ? 5 : 3.5);
      }
    });
    syncLabels(view, F, () => 0);
    // labels of the 2D view: anchors of 'space' items turned back (see toW)
    view.labels && F.items.forEach((it, id) => { const L = view.labels.items.get('free:' + id); if (L) L.o.world = () => { const p = it.pos || it.o.at; return it.hidden || !p ? null : toW(it, p); }; });
  }

  NS.free = { build, draw2d, orbitPoint, RE };
})(window);
