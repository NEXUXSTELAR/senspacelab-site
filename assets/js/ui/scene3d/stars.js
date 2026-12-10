/* SenSpaceLab v7 — scene3d/stars.js : 1 600 deterministic stars and the Sun for GLScene (lot A, agent A1).
 * Same sky at every visit (mulberry32, seed 686): a third of the stars gather near the galactic plane (north galactic
 * pole RA 192.86°, Dec 27.13°, J2000), magnitudes follow a steep count law (many faint, few bright), colours go from
 * blue-white to orange like stellar temperatures. Not a star catalogue: a believable, still sky. The stars live in the
 * inertial frame, so they turn with the sidereal day while the Earth-fixed camera keeps Senegal in view.
 * The Sun is a small disc with a soft glare where it really is (core gives its direction); the Earth hides it.
 */
(function (root) {
  'use strict';
  const NS = root.GLScene3D = root.GLScene3D || {};
  function mulberry32(a) { return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  /** Deterministic star list: [{ v: [x, y, z] (ECI unit), mag, color: [r, g, b] }]. */
  function catalog(n = 1600, seed = 686) {
    const r = mulberry32(seed), D2R = Math.PI / 180, out = [];
    const ra = 192.86 * D2R, de = 27.13 * D2R, gp = [Math.cos(de) * Math.cos(ra), Math.cos(de) * Math.sin(ra), Math.sin(de)];
    // basis of the galactic plane
    const a = [gp[1], -gp[0], 0], al = Math.hypot(a[0], a[1]); a[0] /= al; a[1] /= al;
    const b = [gp[1] * a[2] - gp[2] * a[1], gp[2] * a[0] - gp[0] * a[2], gp[0] * a[1] - gp[1] * a[0]];
    for (let i = 0; i < n; i++) {
      let v;
      if (r() < 0.34) {
        const th = r() * Math.PI * 2, lat = (r() + r() + r() - 1.5) * 0.22;
        const c = Math.cos(lat), s = Math.sin(lat);
        v = [0, 1, 2].map(k => c * (Math.cos(th) * a[k] + Math.sin(th) * b[k]) + s * gp[k]);
      } else {
        const z = r() * 2 - 1, th = r() * Math.PI * 2, s = Math.sqrt(1 - z * z);
        v = [s * Math.cos(th), s * Math.sin(th), z];
      }
      const mag = 6.5 - 5.6 * Math.pow(r(), 6);          // 0.9 .. 6.5, few bright stars
      const t = r();                                        // colour index
      const color = t < 0.18 ? [0.74, 0.83, 1.0] : t < 0.62 ? [0.95, 0.96, 1.0] : t < 0.86 ? [1.0, 0.94, 0.84] : [1.0, 0.80, 0.62];
      out.push({ v, mag, color });
    }
    return out;
  }
  const VERT = `
    attribute float size; attribute vec3 tint; attribute float bright;
    uniform float pr;
    varying vec3 vC; varying float vB;
    void main() {
      vC = tint; vB = bright;
      gl_PointSize = size * pr;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`;
  const FRAG = `
    varying vec3 vC; varying float vB;
    void main() {
      vec2 d = gl_PointCoord - 0.5;
      float r = length(d) * 2.0;
      float a = exp(-r * r * 5.0) * vB;
      if (a < 0.004) discard;
      gl_FragColor = vec4(vC * a, a);
      #include <colorspace_fragment>
    }`;
  const SUN_FRAG = `
    varying vec2 vUv;
    void main() {
      float r = length(vUv - 0.5) * 2.0;
      float core = smoothstep(0.075, 0.06, r);
      float glare = exp(-r * 7.0) * 0.55 + exp(-r * 22.0) * 0.6;
      float a = clamp(core + glare, 0.0, 1.0);
      vec3 c = mix(vec3(1.0, 0.86, 0.55), vec3(1.0, 0.99, 0.95), core);
      gl_FragColor = vec4(c * a, a);
      #include <colorspace_fragment>
    }`;
  function build(ctx) {
    const THREE = ctx.THREE, list = catalog(1600), R = 900;
    const pos = new Float32Array(list.length * 3), size = new Float32Array(list.length), tint = new Float32Array(list.length * 3), bright = new Float32Array(list.length);
    list.forEach((s, i) => {
      pos.set(NS.orbit.toThree(s.v, R), i * 3);
      const k = Math.pow(10, -0.4 * (s.mag - 1.0));          // relative flux
      size[i] = 1.6 + Math.min(3.2, 5.5 * Math.sqrt(k));
      bright[i] = Math.min(1, 0.16 + 1.4 * Math.sqrt(k));
      tint.set(s.color, i * 3);
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('size', new THREE.BufferAttribute(size, 1));
    g.setAttribute('tint', new THREE.BufferAttribute(tint, 3));
    g.setAttribute('bright', new THREE.BufferAttribute(bright, 1));
    const m = new THREE.ShaderMaterial({ uniforms: { pr: ctx.u.pr }, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    const points = new THREE.Points(g, m); points.name = 'stars'; points.renderOrder = -10; points.frustumCulled = false;
    ctx.inertial.add(points);

    // Sun: a camera-facing quad far away along the Sun direction (world frame), occluded by the Earth.
    const sun = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: SUN_FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    sun.renderOrder = -9; sun.name = 'sun'; sun.frustumCulled = false;
    ctx.scene.add(sun);
    return {
      points, sun, catalog: list,
      update(camera) {
        const d = ctx.u.sunDir.value;
        sun.position.set(d.x * 600, d.y * 600, d.z * 600);
        sun.quaternion.copy(camera.quaternion);
        const s = 600 * 0.16; sun.scale.set(s, s, 1);
      },
      dispose() { ctx.inertial.remove(points); ctx.scene.remove(sun); ctx.disposeTree(points); ctx.disposeTree(sun); },
    };
  }
  NS.stars = { build, catalog, mulberry32 };
})(window);
