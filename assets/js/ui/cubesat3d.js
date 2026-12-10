/* SenSpaceLab v7 — GLCubeSat : small standalone viewer for the models of scene3d (sat.js, ground.js, launcher.js).
 * Lot A, agent A2. Used by the test bench (scene-lab-modeles.html) and as a fallback while GLScene (core.js) is not there.
 * On a page that has GLScene, use scene.setSatellite / setStations instead: one WebGLRenderer per page (contract §8.1).
 *
 *   const v = GLCubeSat.viewer(host, { env: 'studio'|'space'|'dusk', background: 0x0A0D14, quality: 'high'|'low', reduced })
 *     v.add(model)         model = handle of GLSatModel.create / GLGroundModel.create / GLLauncherModel.create (.group, .update(dt))
 *     v.frame(box3?, { az, el, pad, instant })  fits the camera on a box (default: every model) ; soft spring
 *     v.orbit({ az, el, dist, target })    sets the camera
 *     v.raycast(clientX, clientY)          -> THREE.Raycaster aimed from the camera
 *     v.on('frame', fn(dt)) ; v.kick() ; v.render() ; v.dispose()
 *
 * Legacy v6 API kept: GLCubeSat.create(host, { explode, autoRotate, size }) -> { setExplode, focus, parts, … }.
 */
(function () {
  'use strict';

  function viewer(host, opts) {
    const THREE = window.THREE, M = window.GLSatModel;
    const o = Object.assign({ env: 'studio', background: 0x0A0D14, quality: 'high', reduced: false, autoRotate: false, shadows: true, exposure: 1 }, opts || {});
    const hi = o.quality !== 'low';
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, preserveDrawingBuffer: !!o.preserve, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, hi ? 2 : 1));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = o.exposure;
    renderer.setClearColor(o.background, 1);
    renderer.shadowMap.enabled = !!o.shadows;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    const cv = renderer.domElement;
    cv.setAttribute('aria-hidden', 'true');
    cv.style.display = 'block'; cv.style.width = '100%'; cv.style.height = '100%'; cv.style.touchAction = 'none';
    host.appendChild(cv);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(o.background);
    let envRT = M.kit.environment(THREE, renderer, o.env);
    scene.environment = envRT.texture;
    const camera = new THREE.PerspectiveCamera(28, 1, 0.01, 2000);

    // light rig: the Sun (key, shadows), a cool rim, and a faint fill from below (Earth or ground)
    const key = new THREE.DirectionalLight(0xFFF4E6, o.env === 'dusk' ? 3.2 : 2.8);
    key.position.set(5, 6, 4);
    key.castShadow = !!o.shadows;
    key.shadow.mapSize.set(hi ? 2048 : 1024, hi ? 2048 : 1024);
    key.shadow.bias = -0.0004; key.shadow.normalBias = 0.02;
    scene.add(key, key.target);
    const rim = new THREE.DirectionalLight(0x9DB7FF, o.env === 'dusk' ? 0.6 : 1.1);
    rim.position.set(-5, 2.5, -4); scene.add(rim);
    const fill = new THREE.HemisphereLight(0x223047, o.env === 'dusk' ? 0x2a241f : 0x0d1f3a, o.env === 'dusk' ? 0.5 : 0.35);
    scene.add(fill);

    const models = [];
    const listeners = { frame: [] };
    const cam = { az: 0.72, el: 0.32, dist: 6, target: new THREE.Vector3() };
    const goal = { az: cam.az, el: cam.el, dist: cam.dist, target: cam.target.clone() };
    const S = window.GLSpring;
    const vel = { az: 0, el: 0, dist: 0, tx: 0, ty: 0, tz: 0 };
    let W = 1, H = 1, raf = 0, last = 0, visible = true, dragging = null, disposed = false, autoRot = !!o.autoRotate;

    function placeCamera() {
      const ce = Math.cos(cam.el);
      camera.position.set(cam.target.x + Math.sin(cam.az) * ce * cam.dist, cam.target.y + Math.sin(cam.el) * cam.dist, cam.target.z + Math.cos(cam.az) * ce * cam.dist);
      camera.lookAt(cam.target);
      camera.near = Math.max(0.01, cam.dist / 200); camera.far = cam.dist * 60 + 50; camera.updateProjectionMatrix();
    }
    function snap() { cam.az = goal.az; cam.el = goal.el; cam.dist = goal.dist; cam.target.copy(goal.target); Object.keys(vel).forEach(k => { vel[k] = 0; }); }
    function stepCamera(dt) {
      if (o.reduced || !S) { snap(); return false; }
      let moving = false;
      const sp = (k, val, tgt) => {
        let st = { x: val, v: vel[k] }, left = Math.min(dt, 0.1);
        while (left > 1e-6) { const h = Math.min(left, 1 / 240); st = S.step(st, tgt, { k: 90, c: 19, m: 1 }, h); left -= h; }
        vel[k] = st.v;
        if (Math.abs(st.x - tgt) < 1e-4 * Math.max(1, Math.abs(tgt)) && Math.abs(st.v) < 1e-3) { vel[k] = 0; return tgt; }
        moving = true; return st.x;
      };
      cam.az = sp('az', cam.az, goal.az); cam.el = sp('el', cam.el, goal.el); cam.dist = sp('dist', cam.dist, goal.dist);
      cam.target.set(sp('tx', cam.target.x, goal.target.x), sp('ty', cam.target.y, goal.target.y), sp('tz', cam.target.z, goal.target.z));
      return moving;
    }
    function fitShadow() {
      const b = new THREE.Box3();
      models.forEach(m => b.union(m.shadowBox ? m.shadowBox() : new THREE.Box3().setFromObject(m.group)));
      if (b.isEmpty()) return;
      const c = b.getCenter(new THREE.Vector3()), r = b.getSize(new THREE.Vector3()).length() / 2 + 0.2;
      key.target.position.copy(c);
      key.position.copy(c).add((api ? api.keyDir : new THREE.Vector3(5, 6, 4).normalize()).clone().multiplyScalar(r * 3));
      const sc = key.shadow.camera; sc.left = -r; sc.right = r; sc.top = r; sc.bottom = -r; sc.near = 0.05; sc.far = r * 6; sc.updateProjectionMatrix();
    }
    function frame(t) {
      raf = 0;
      if (disposed || !visible) return;
      const dt = last ? Math.min(0.05, (t - last) / 1000) : 1 / 60; last = t;
      let moving = false;
      models.forEach(m => { if (m.update && m.update(dt)) moving = true; });
      if (autoRot && !dragging && !o.reduced) { goal.az += dt * 0.12; moving = true; }
      if (stepCamera(dt)) moving = true;
      listeners.frame.forEach(f => { if (f(dt) === true) moving = true; });
      placeCamera();
      renderer.render(scene, camera);
      if (moving || dragging) kick(); else last = 0;
    }
    function kick() { if (!raf && !disposed) raf = requestAnimationFrame(frame); }
    function resize() {
      const r = host.getBoundingClientRect(); W = Math.max(1, Math.round(r.width)); H = Math.max(1, Math.round(r.height));
      renderer.setSize(W, H, false); camera.aspect = W / H; camera.updateProjectionMatrix(); kick();
    }
    const ro = new ResizeObserver(resize); ro.observe(host);
    let io = null;
    if ('IntersectionObserver' in window) { io = new IntersectionObserver(es => { visible = es[0].isIntersecting; if (visible) kick(); }); io.observe(host); }
    const onVis = () => { visible = !document.hidden; if (visible) kick(); };
    document.addEventListener('visibilitychange', onVis);

    // pointer orbit (drag), wheel zoom
    cv.addEventListener('pointerdown', e => { dragging = { x: e.clientX, y: e.clientY, az: goal.az, el: goal.el, moved: false }; try { cv.setPointerCapture(e.pointerId); } catch (err) { /* synthetic */ } });
    cv.addEventListener('pointermove', e => {
      if (!dragging) return;
      const dx = e.clientX - dragging.x, dy = e.clientY - dragging.y;
      if (Math.abs(dx) + Math.abs(dy) > 3) dragging.moved = true;
      if (!dragging.moved) return;
      goal.az = dragging.az - dx * 0.008; goal.el = Math.max(-1.3, Math.min(1.3, dragging.el + dy * 0.006));
      if (o.reduced || !S) snap();
      autoRot = false; kick();
    });
    const up = () => { if (dragging) { api.lastDragMoved = dragging.moved; dragging = null; kick(); } };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    cv.addEventListener('wheel', e => { e.preventDefault(); goal.dist = Math.max(0.3, Math.min(600, goal.dist * Math.exp(e.deltaY * 0.001))); kick(); }, { passive: false });

    const api = {
      THREE, renderer, scene, camera, key, rim, fill, canvas: cv, lastDragMoved: false,
      add(m) { models.push(m); scene.add(m.group); fitShadow(); kick(); return m; },
      remove(m) { const i = models.indexOf(m); if (i >= 0) models.splice(i, 1); scene.remove(m.group); kick(); },
      get models() { return models.slice(); },
      frame(box, fo) {
        fo = fo || {};
        if (!box) { box = new THREE.Box3(); models.forEach(m => box.union(m.bounds ? m.bounds() : new THREE.Box3().setFromObject(m.group))); }
        const c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3());
        const r = s.length() / 2 * (fo.pad || 1.05);
        const fov = camera.fov * Math.PI / 180, fovH = 2 * Math.atan(Math.tan(fov / 2) * (W / H));
        const dist = r / Math.sin(Math.min(fov, fovH) / 2);
        if (fo.az !== undefined) goal.az = fo.az;
        if (fo.el !== undefined) goal.el = fo.el;
        goal.dist = dist; goal.target.copy(c);
        if (fo.offset) goal.target.add(fo.offset);
        if (fo.instant || o.reduced) snap();
        fitShadow(); kick();
        return { center: c, dist };
      },
      orbit(p) {
        if (p.az !== undefined) goal.az = p.az;
        if (p.el !== undefined) goal.el = p.el;
        if (p.dist !== undefined) goal.dist = p.dist;
        if (p.target) goal.target.copy(p.target);
        if (p.instant || o.reduced) snap();
        kick();
      },
      get view() { return { az: cam.az, el: cam.el, dist: cam.dist, target: cam.target.clone() }; },
      autoRotate(v) { autoRot = !!v; kick(); },
      raycast(x, y) {
        const r = cv.getBoundingClientRect(), rc = new THREE.Raycaster();
        rc.setFromCamera(new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1), camera);
        return rc;
      },
      project(v3) { const v = v3.clone().project(camera); return { x: (v.x * 0.5 + 0.5) * W, y: (-v.y * 0.5 + 0.5) * H, behind: v.z > 1 }; },
      setReduced(v) { o.reduced = !!v; models.forEach(m => m.setReduced && m.setReduced(o.reduced)); kick(); },
      on(ev, fn) { (listeners[ev] = listeners[ev] || []).push(fn); return () => { listeners[ev] = listeners[ev].filter(f => f !== fn); }; },
      kick, fitShadow,
      /** Change the lighting mood ('studio' | 'space' | 'dusk') and the background, on the same renderer. */
      setEnv(mood, background) {
        if (mood && mood !== o.env) {
          o.env = mood; envRT.dispose(); envRT = M.kit.environment(THREE, renderer, mood); scene.environment = envRT.texture;
          key.intensity = mood === 'dusk' ? 3.2 : 2.8; rim.intensity = mood === 'dusk' ? 0.6 : 1.1;
          fill.groundColor.setHex(mood === 'dusk' ? 0x2a241f : 0x0d1f3a); fill.intensity = mood === 'dusk' ? 0.5 : 0.35;
        }
        if (background !== undefined) { if (background && background.isTexture) scene.background = background; else { scene.background = new THREE.Color(background); renderer.setClearColor(background, 1); } }
        kick();
      },
      setKey(dir, intensity) { api.keyDir.set(dir[0], dir[1], dir[2]).normalize(); if (intensity !== undefined) key.intensity = intensity; fitShadow(); kick(); },
      keyDir: new THREE.Vector3(5, 6, 4).normalize(),
      render() { placeCamera(); renderer.render(scene, camera); },
      get size() { return { width: W, height: H }; },
      dispose() {
        disposed = true; if (raf) cancelAnimationFrame(raf);
        ro.disconnect(); if (io) io.disconnect(); document.removeEventListener('visibilitychange', onVis);
        models.slice().forEach(m => { if (m.dispose) m.dispose(); });
        models.length = 0;
        envRT.dispose(); scene.environment = null;
        key.dispose(); rim.dispose(); fill.dispose();
        renderer.dispose();
        cv.remove();
      },
    };
    resize(); placeCamera();
    return api;
  }

  /* -------------------------------------------------------- legacy v6 API (one generic CubeSat, kept for old clients) */
  function create(host, opts) {
    const o = Object.assign({ explode: 0, autoRotate: true, size: '1U' }, opts || {});
    const reduced = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
    const v = viewer(host, { env: 'space', reduced, autoRotate: o.autoRotate });
    const sat = v.add(window.GLSatModel.create(window.THREE, { size: o.size, explode: o.explode, reduced }));
    v.frame(null, { instant: true, az: 0.72, el: 0.3 });
    return {
      THREE: window.THREE, scene: v.scene, camera: v.camera, renderer: v.renderer, viewer: v, model: sat,
      parts: sat.parts.map(p => Object.assign({ obj: null }, p)),
      setExplode(k) { sat.setExplode(k); v.kick(); },
      focus(id) { sat.focus(id); v.kick(); },
      get explode() { return sat.state.explode; },
      kick: v.kick, dispose: v.dispose,
    };
  }

  window.GLCubeSat = { viewer, create };
})();
