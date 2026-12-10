/* SenSpaceLab v7 — scene3d/swath.js : what a satellite sees, for GLScene (lot A, agent A1).
 *   footprint(ctx, color)  visibility circle at a minimum elevation (central angle λ = acos(R cos e / (R + h)) − e),
 *                          drawn on the ground with a light cone from the satellite to the circle;
 *   ribbon(ctx, color)     swath: a band of the given width (km) along the ground track, the part already swept;
 *   cap(ctx, color)        station visibility: the patch of the orbit shell where a satellite is above minEl
 *                          for that station (exactly where contact is possible), with its ground circle.
 * Earth-fixed objects (ctx.world). Geometry in three axes, 1 unit = Earth radius.
 */
(function (root) {
  'use strict';
  const NS = root.GLScene3D = root.GLScene3D || {};
  const N = 96;
  function basis(c) {
    const up = Math.abs(c[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    let e1 = [up[1] * c[2] - up[2] * c[1], up[2] * c[0] - up[0] * c[2], up[0] * c[1] - up[1] * c[0]];
    const l = Math.hypot(...e1); e1 = e1.map(x => x / l);
    const e2 = [c[1] * e1[2] - c[2] * e1[1], c[2] * e1[0] - c[0] * e1[2], c[0] * e1[1] - c[1] * e1[0]];
    return [e1, e2];
  }
  /** Small circle of central angle lam around unit vector c, at radius r: Float32Array of n+1 points. */
  function circle(c, lam, r, n = N) {
    const [e1, e2] = basis(c), out = new Float32Array((n + 1) * 3), cl = Math.cos(lam), sl = Math.sin(lam);
    for (let i = 0; i <= n; i++) {
      const t = i / n * Math.PI * 2, ct = Math.cos(t), st = Math.sin(t);
      for (let k = 0; k < 3; k++) out[i * 3 + k] = r * (cl * c[k] + sl * (ct * e1[k] + st * e2[k]));
    }
    return out;
  }
  const norm = v => { const l = Math.hypot(v[0], v[1], v[2]); return [v[0] / l, v[1] / l, v[2] / l]; };

  function translucent(ctx, color, opacity) {
    const THREE = ctx.THREE;
    return new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide });
  }

  function footprint(ctx, color) {
    const THREE = ctx.THREE, group = new THREE.Group(); group.name = 'footprint';
    const line = ctx.line({ color, width: 1.6, opacity: 1, capacity: N + 1 });
    group.add(line.mesh);
    // cone: N triangles from the apex to the circle
    const cg = new THREE.BufferGeometry(); cg.setAttribute('position', new THREE.BufferAttribute(new Float32Array((N + 1) * 3 * 2), 3));
    const idx = []; for (let i = 0; i < N; i++) idx.push(0, i + 1, i + 2); cg.setIndex(idx);
    const coneMat = translucent(ctx, color, 0.1);
    const cone = new THREE.Mesh(cg, coneMat); cone.renderOrder = 3; group.add(cone);
    // ground disc
    const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(new Float32Array((N + 2) * 3), 3)); dg.setIndex(idx.slice());
    const discMat = translucent(ctx, color, 0.14);
    const disc = new THREE.Mesh(dg, discMat); disc.renderOrder = 3; group.add(disc);
    ctx.world.add(group);
    let k = 0;
    return {
      group,
      update(satW, hKm, minElDeg, opacity) {
        k = opacity; group.visible = opacity > 0.01 && !!satW;
        if (!group.visible) return;
        const c = norm(satW), lam = NS.orbit.footprintAngle(hKm, minElDeg);
        const ring = circle(c, lam, 1.003);
        line.setPoints(ring); line.set({ opacity });
        const cp = cg.attributes.position.array; cp.set(satW, 0); cp.set(ring, 3); cg.attributes.position.needsUpdate = true; cg.computeBoundingSphere();
        const dp = dg.attributes.position.array; dp.set(c.map(x => x * 1.002), 0); dp.set(circle(c, lam, 1.002), 3); dg.attributes.position.needsUpdate = true; dg.computeBoundingSphere();
        coneMat.opacity = 0.07 * opacity; discMat.opacity = 0.13 * opacity;
      },
      get opacity() { return k; },
      dispose() { ctx.world.remove(group); ctx.disposeTree(group); },
    };
  }

  function ribbon(ctx, color) {
    const THREE = ctx.THREE, CAP = 1200;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(CAP * 2 * 3), 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('alpha', new THREE.BufferAttribute(new Float32Array(CAP * 2), 1).setUsage(THREE.DynamicDrawUsage));
    const idx = []; for (let i = 0; i < CAP - 1; i++) idx.push(2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 1, 2 * i + 3, 2 * i + 2); g.setIndex(idx);
    const m = new THREE.ShaderMaterial({
      uniforms: { color: { value: new THREE.Color(color) }, opacity: { value: 1 } },
      vertexShader: 'attribute float alpha; varying float vA; void main(){ vA = alpha; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform vec3 color; uniform float opacity; varying float vA; void main(){ gl_FragColor = vec4(color, vA * opacity * 0.26); \n#include <colorspace_fragment>\n }',
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(g, m); mesh.renderOrder = 3; mesh.frustumCulled = false; mesh.name = 'swath';
    ctx.world.add(mesh);
    return {
      mesh,
      /** pts: Float32Array of unit ground points (three axes), oldest first; halfAngle in radians; fade along. */
      update(pts, halfAngle, opacity) {
        const n = Math.min(CAP, pts.length / 3);
        mesh.visible = opacity > 0.01 && n > 1;
        if (!mesh.visible) return;
        const P = g.attributes.position.array, A = g.attributes.alpha.array;
        for (let i = 0; i < n; i++) {
          const p = [pts[i * 3], pts[i * 3 + 1], pts[i * 3 + 2]], j = Math.min(n - 1, i + 1), q = i === j ? [pts[(i - 1) * 3], pts[(i - 1) * 3 + 1], pts[(i - 1) * 3 + 2]] : [pts[j * 3], pts[j * 3 + 1], pts[j * 3 + 2]];
          let d = [q[0] - p[0], q[1] - p[1], q[2] - p[2]]; if (i === j) d = d.map(x => -x);
          const s = norm([p[1] * d[2] - p[2] * d[1], p[2] * d[0] - p[0] * d[2], p[0] * d[1] - p[1] * d[0]]);
          const c = Math.cos(halfAngle), sn = Math.sin(halfAngle), r = 1.0018;
          for (let k = 0; k < 3; k++) { P[i * 6 + k] = r * (c * p[k] + sn * s[k]); P[i * 6 + 3 + k] = r * (c * p[k] - sn * s[k]); }
          const a = Math.pow(i / Math.max(1, n - 1), 0.8);
          A[i * 2] = a; A[i * 2 + 1] = a;
        }
        g.setDrawRange(0, (n - 1) * 6);
        g.attributes.position.needsUpdate = true; g.attributes.alpha.needsUpdate = true;
        m.uniforms.opacity.value = opacity;
      },
      dispose() { ctx.world.remove(mesh); ctx.disposeTree(mesh); },
    };
  }

  /** Station visibility cap on the orbit shell of altitude hKm. */
  function cap(ctx, color) {
    const THREE = ctx.THREE, group = new THREE.Group(); group.name = 'station-cap';
    const edge = ctx.line({ color, width: 1.3, opacity: 0.8, dash: 'dashed', capacity: N + 1 });
    const ground = ctx.line({ color, width: 1.2, opacity: 0.6, capacity: N + 1 });
    group.add(edge.mesh, ground.mesh);
    const SEG = 12;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array((SEG + 1) * (N + 1) * 3), 3));
    const idx = []; for (let s = 0; s < SEG; s++) for (let i = 0; i < N; i++) { const a = s * (N + 1) + i, b = a + N + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); } g.setIndex(idx);
    const mat = translucent(ctx, color, 0.08);
    const mesh = new THREE.Mesh(g, mat); mesh.renderOrder = 3; group.add(mesh);
    ctx.world.add(group);
    let key = '';
    return {
      group,
      update(stationUnit, hKm, minElDeg, opacity, active) {
        group.visible = opacity > 0.01;
        if (!group.visible) return;
        const k2 = stationUnit.join() + hKm.toFixed(0) + minElDeg;
        const lam = NS.orbit.footprintAngle(hKm, minElDeg), r = 1 + hKm / NS.orbit.RE;
        if (k2 !== key) {
          key = k2;
          edge.setPoints(circle(stationUnit, lam, r)); ground.setPoints(circle(stationUnit, lam, 1.003));
          const P = g.attributes.position.array;
          for (let s = 0; s <= SEG; s++) P.set(circle(stationUnit, lam * s / SEG, r, N), s * (N + 1) * 3);
          g.attributes.position.needsUpdate = true; g.computeBoundingSphere();
        }
        mat.opacity = (active ? 0.16 : 0.06) * opacity;
        edge.set({ opacity: (active ? 1 : 0.6) * opacity }); ground.set({ opacity: 0.5 * opacity });
      },
      dispose() { ctx.world.remove(group); ctx.disposeTree(group); },
    };
  }
  NS.swath = { footprint, ribbon, cap, circle };
})(window);
