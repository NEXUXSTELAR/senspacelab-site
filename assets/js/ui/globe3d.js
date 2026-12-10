/* SenSpaceLab — GLGlobe: a small three.js Earth for "porthole" scenes (home, missions explorer).
 * Classic script (works over file://). Needs window.THREE (vendor/three.min.js).
 * Texture: window.GL_TEX.earthDay (data URI, same-origin safe over file://) if present,
 * otherwise a map drawn from Natural Earth (window.WORLD50 + topojson) on a canvas.
 *
 * const g = GLGlobe.create(el, { lat: 14.5, lon: -14.5, dist: 3.2 })
 *   g.ll(lat, lon, r)            -> THREE.Vector3 on/above the sphere (r in Earth radii, 1 = surface)
 *   g.addLine(points, color, opacity) points: [{lat, lon, alt_km}]
 *   g.addDot(lat, lon, alt_km, color, size) -> mesh
 *   g.addLabel(el, getVec3)       HTML label positioned each frame
 *   g.flyTo({lat, lon, dist}, ms) / g.setView({lat, lon, dist})
 *   g.onFrame(fn(t))              per-frame hook
 */
(function () {
  'use strict';
  const D2R = Math.PI / 180;
  const RE_KM = 6371;
  const reduced = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  // deterministic pseudo-random (stars must not change between visits)
  function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

  function drawFallbackTexture() {
    const W = 2048, H = 1024, cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    const c = cv.getContext('2d');
    c.fillStyle = '#0D2747'; c.fillRect(0, 0, W, H);
    if (window.WORLD50 && window.topojson && window.d3) {
      const proj = d3.geoEquirectangular().scale(W / (2 * Math.PI)).translate([W / 2, H / 2]);
      const path = d3.geoPath(proj, c);
      const land = topojson.feature(WORLD50, WORLD50.objects.countries);
      c.fillStyle = '#3B5E3F'; c.beginPath(); path(land); c.fill();
      c.strokeStyle = 'rgba(255,255,255,.18)'; c.lineWidth = 1; c.beginPath(); path(topojson.mesh(WORLD50, WORLD50.objects.countries, (a, b) => a !== b)); c.stroke();
      const sn = land.features.find(f => f.id === '686');
      if (sn) { c.fillStyle = '#5E8F55'; c.beginPath(); path(sn); c.fill(); }
    }
    return cv;
  }

  function create(host, opts = {}) {
    const THREE = window.THREE;
    if (!THREE) throw new Error('three.js missing');
    const o = Object.assign({ lat: 14.5, lon: -14.5, dist: 3.2, fov: 32, stars: 1600, autoRotate: 0, interactive: true, sunLon: null }, opts);

    let W = 1, H = 1, visible = true, needs = true, raf = 0;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, preserveDrawingBuffer: false });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearColor(0x050A18, 1);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    host.appendChild(renderer.domElement);
    renderer.domElement.setAttribute('aria-hidden', 'true');

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(o.fov, 1, 0.01, 200);
    const earth = new THREE.Group(); scene.add(earth);

    // light: a sun from the camera side, slightly offset, so the day face reads well
    scene.add(new THREE.AmbientLight(0xffffff, 0.35));
    const sun = new THREE.DirectionalLight(0xffffff, 2.2); scene.add(sun);

    // Earth
    let tex;
    if (window.GL_TEX && GL_TEX.earthDay) { tex = new THREE.TextureLoader().load(GL_TEX.earthDay, () => { needs = true; }); }
    else tex = new THREE.CanvasTexture(drawFallbackTexture());
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    const globe = new THREE.Mesh(new THREE.SphereGeometry(1, 128, 96), new THREE.MeshPhongMaterial({ map: tex, shininess: 6, specular: 0x223344 }));
    earth.add(globe);

    // thin atmosphere limb (physical: ~100 km of air), view-dependent rim
    const atm = new THREE.Mesh(new THREE.SphereGeometry(1.012, 96, 64), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.BackSide, blending: THREE.AdditiveBlending,
      vertexShader: 'varying vec3 vN; varying vec3 vP; void main(){ vN = normalize(normalMatrix*normal); vec4 p = modelViewMatrix*vec4(position,1.0); vP = p.xyz; gl_Position = projectionMatrix*p; }',
      fragmentShader: 'varying vec3 vN; varying vec3 vP; void main(){ float k = pow(1.0 - abs(dot(normalize(-vP), vN)), 5.0); gl_FragColor = vec4(0.4,0.65,1.0,1.0)*k*0.55; }',
    }));
    earth.add(atm);

    // stars
    if (o.stars) {
      const r = rng(686), pos = new Float32Array(o.stars * 3), col = new Float32Array(o.stars * 3);
      for (let i = 0; i < o.stars; i++) {
        const u = r() * 2 - 1, th = r() * Math.PI * 2, s = Math.sqrt(1 - u * u), R = 60 + r() * 30;
        pos.set([R * s * Math.cos(th), R * u, R * s * Math.sin(th)], i * 3);
        const b = 0.45 + r() * 0.55; col.set([b, b, b * (0.92 + r() * 0.12)], i * 3);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      scene.add(new THREE.Points(g, new THREE.PointsMaterial({ size: 1.4, sizeAttenuation: false, vertexColors: true })));
    }

    // geographic helper: three.js sphere texture maps lon -180 at -X... -> use standard conversion
    function ll(lat, lon, r = 1) {
      const phi = (90 - lat) * D2R, th = (lon + 180) * D2R;
      return new THREE.Vector3(-r * Math.sin(phi) * Math.cos(th), r * Math.cos(phi), r * Math.sin(phi) * Math.sin(th));
    }

    function addLine(points, color = 0x5CC8F0, opacity = 0.9) {
      const g = new THREE.BufferGeometry().setFromPoints(points.map(p => ll(p.lat, p.lon, 1 + (p.alt || 0) / RE_KM)));
      const line = new THREE.Line(g, new THREE.LineBasicMaterial({ color, transparent: opacity < 1, opacity }));
      earth.add(line); needs = true; return line;
    }
    function addDot(lat, lon, alt = 0, color = 0xFFC629, size = 0.012) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(size, 16, 12), new THREE.MeshBasicMaterial({ color }));
      m.position.copy(ll(lat, lon, 1 + alt / RE_KM)); earth.add(m); needs = true; return m;
    }
    function addOutline(geo, color = 0xFFC629, alt = 0.002) {
      // geo: GeoJSON Polygon/MultiPolygon feature
      const polys = geo.geometry.type === 'Polygon' ? [geo.geometry.coordinates] : geo.geometry.coordinates;
      const group = new THREE.Group();
      polys.forEach(poly => poly.forEach(ring => {
        const g = new THREE.BufferGeometry().setFromPoints(ring.map(([lon, lat]) => ll(lat, lon, 1 + alt)));
        group.add(new THREE.Line(g, new THREE.LineBasicMaterial({ color })));
      }));
      earth.add(group); needs = true; return group;
    }

    // labels (HTML) projected each frame
    const labels = [];
    const layer = document.createElement('div'); layer.className = 'globe-labels'; host.appendChild(layer);
    function addLabel(el, getVec) { layer.appendChild(el); labels.push({ el, getVec }); needs = true; return el; }

    // view: camera on a sphere around the Earth, looking at its centre (+ optional screen offset)
    const view = { lat: o.lat, lon: o.lon, dist: o.dist, shiftX: o.shiftX || 0 };
    function applyView() {
      camera.position.copy(ll(view.lat, view.lon, view.dist));
      camera.up.set(0, 1, 0);
      camera.lookAt(0, 0, 0);
      if (view.shiftX) camera.setViewOffset(W, H, -view.shiftX * W, 0, W, H); else camera.clearViewOffset();
      // sun slightly to the upper left of the viewer
      const lp = ll(view.lat + 25, (o.sunLon == null ? view.lon - 35 : o.sunLon), 10);
      sun.position.copy(lp);
    }
    let tween = null;
    function flyTo(to, ms = 1800) {
      if (reduced) { Object.assign(view, to); needs = true; return; }
      const from = Object.assign({}, view), t0 = performance.now();
      let dlon = (to.lon == null ? 0 : ((to.lon - from.lon + 540) % 360) - 180);
      tween = t => {
        const k = Math.min(1, (t - t0) / ms), e = k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
        if (to.lat != null) view.lat = from.lat + (to.lat - from.lat) * e;
        if (to.lon != null) view.lon = from.lon + dlon * e;
        if (to.dist != null) view.dist = from.dist + (to.dist - from.dist) * e;
        if (to.shiftX != null) view.shiftX = from.shiftX + (to.shiftX - from.shiftX) * e;
        if (k >= 1) tween = null;
      };
    }
    function setView(v) { Object.assign(view, v); needs = true; }

    // drag to rotate
    if (o.interactive) {
      const cv = renderer.domElement; let drag = null;
      cv.style.touchAction = 'pan-y'; cv.style.cursor = 'grab';
      cv.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY, lat: view.lat, lon: view.lon }; cv.setPointerCapture(e.pointerId); cv.style.cursor = 'grabbing'; tween = null; });
      cv.addEventListener('pointermove', e => {
        if (!drag) return;
        const k = 0.25 * view.dist / 3;
        view.lon = drag.lon - (e.clientX - drag.x) * k; view.lat = Math.max(-80, Math.min(80, drag.lat + (e.clientY - drag.y) * k)); needs = true;
      });
      const end = () => { drag = null; cv.style.cursor = 'grab'; };
      cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
    }

    // size
    function resize() {
      const r = host.getBoundingClientRect(); W = Math.max(1, r.width); H = Math.max(1, r.height);
      renderer.setSize(W, H, false); renderer.domElement.style.width = W + 'px'; renderer.domElement.style.height = H + 'px';
      camera.aspect = W / H; camera.updateProjectionMatrix(); needs = true;
    }
    new ResizeObserver(resize).observe(host); resize();

    // loop, paused when off screen
    const hooks = [];
    if ('IntersectionObserver' in window) new IntersectionObserver(es => { visible = es[0].isIntersecting; if (visible) kick(); }).observe(host);
    const v3 = new THREE.Vector3();
    function frame(t) {
      raf = 0;
      if (!visible) return;
      if (tween) tween(t);
      if (o.autoRotate && !reduced) view.lon += o.autoRotate;
      hooks.forEach(f => f(t));
      applyView();
      renderer.render(scene, camera);
      // labels
      const camDir = camera.position.clone().normalize();
      labels.forEach(L => {
        const p = L.getVec(); if (!p) { L.el.style.display = 'none'; return; }
        const facing = p.clone().normalize().dot(camDir) > 0.08 || p.length() > 1.05 && p.clone().normalize().dot(camDir) > -0.2;
        v3.copy(p).applyMatrix4(earth.matrixWorld).project(camera);
        L.el.style.display = facing && v3.z < 1 ? '' : 'none';
        L.el.style.transform = `translate(${(v3.x * .5 + .5) * W}px, ${(-v3.y * .5 + .5) * H}px)`;
      });
      needs = false;
      if (tween || o.autoRotate || hooks.length) kick();
    }
    function kick() { if (!raf) raf = requestAnimationFrame(frame); }
    kick();

    return {
      THREE, scene, camera, renderer, earth, globe, view, ll, addLine, addDot, addOutline, addLabel, flyTo, setView,
      onFrame(f) { hooks.push(f); kick(); }, kick,
      set autoRotate(v) { o.autoRotate = v; kick(); },
    };
  }

  window.GLGlobe = { create, RE_KM };
})();
