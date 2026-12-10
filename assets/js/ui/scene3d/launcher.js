/* SenSpaceLab v7 — scene3d/launcher.js : a GENERIC two-stage launcher with a fairing, built in code for three.js r158.
 * Lot A, agent A2. For the climb of the home page (plan §4.5) and the rocket lessons. It copies no real launcher:
 * no name, no logo, no flag ; proportions are those of a small orbital launcher in general.
 *
 *   const L = GLLauncherModel.create(THREE, { stage: 0..1, fairing: 0..1, thrust: 0..1, quality, reduced })
 *   L.group                  THREE.Group, 1 unit = 1 m, Y up, the base of the first stage at y = 0
 *   L.setStage(k)            0 stacked ; 1 first stage separated and falling away, second stage engine lit
 *   L.setFairing(k)          0 closed ; 1 both halves open and drift away (the payload shows)
 *   L.setThrust(k)           plume of the active engine (0 = off)
 *   L.update(dt) -> moving ; L.bounds(box, settled, { core }) ; L.pick(raycaster) ; L.dispose()
 * Pure: LAYOUT, stageOffset(k), fairingOffset(k) (tests/unit/sat-model.test.js).
 */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GLLauncherModel = api;
})(typeof self !== 'undefined' ? self : this, function (root) {
  'use strict';

  /* ====================================================================== pure part (metres) */
  const LAYOUT = Object.freeze({
    r: 1.0, // stage radius
    stage1: Object.freeze({ y0: 0, y1: 15.5 }),
    interstage: Object.freeze({ y0: 15.5, y1: 17.6 }),
    stage2: Object.freeze({ y0: 17.6, y1: 22.6 }),
    fairing: Object.freeze({ y0: 22.6, y1: 30.2, r: 1.15, cyl: 3.2 }),
  });
  const clamp = (k, a, b) => Math.max(a, Math.min(b, Number(k) || 0));
  /** First stage after separation: drop (m, downwards), sideways drift (m) and tumble (rad). */
  function stageOffset(k) { k = clamp(k, 0, 1); return { drop: -(5 * k * k + 1.0 * k) + 0, drift: 0.9 * k * k, tumble: 0.28 * k * k }; }
  /** Fairing halves: opening angle around their base hinge (rad) and sideways drift (m). */
  function fairingOffset(k) { k = clamp(k, 0, 1); return { angle: 0.55 * Math.min(1, k * 1.6), out: 3.2 * Math.max(0, k - 0.35) / 0.65 }; }

  const countMeshes = g => { let n = 0; g.traverse(x => { if (x.isMesh) n++; }); return n; };
  /** Merge the direct mesh children of `parent` that share a material into one mesh (positions, normals and uv baked
   *  in the parent's frame). Plumes (noPick) and meshes with other attributes stay as they are. */
  function mergeByMaterial(THREE, parent, B) {
    const byMat = new Map();
    parent.children.forEach(x => {
      if (!x.isMesh || x.userData.noPick || Array.isArray(x.material)) return;
      const a = x.geometry.attributes;
      if (!a.position || !a.normal || !a.uv || Object.keys(a).length !== 3) return;
      if (!byMat.has(x.material)) byMat.set(x.material, []);
      byMat.get(x.material).push(x);
    });
    byMat.forEach((list, mat) => {
      if (list.length < 2) return;
      let nv = 0, ni = 0;
      list.forEach(x => { const g = x.geometry; nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; });
      const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), uv = new Float32Array(nv * 2);
      const idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
      const v = new THREE.Vector3(), nm = new THREE.Matrix3();
      let ov = 0, oi = 0;
      list.forEach(x => {
        x.updateMatrix();
        nm.getNormalMatrix(x.matrix);
        const g = x.geometry, P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv;
        for (let i = 0; i < P.count; i++) {
          v.fromBufferAttribute(P, i).applyMatrix4(x.matrix); pos.set([v.x, v.y, v.z], (ov + i) * 3);
          v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); nor.set([v.x, v.y, v.z], (ov + i) * 3);
          uv[(ov + i) * 2] = U.getX(i); uv[(ov + i) * 2 + 1] = U.getY(i);
        }
        if (g.index) for (let i = 0; i < g.index.count; i++) idx[oi + i] = g.index.getX(i) + ov;
        else for (let i = 0; i < P.count; i++) idx[oi + i] = i + ov;
        oi += g.index ? g.index.count : P.count; ov += P.count;
      });
      const merged = B.add(new THREE.BufferGeometry());
      merged.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      merged.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
      merged.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      merged.setIndex(new THREE.BufferAttribute(idx, 1));
      merged.computeBoundingBox(); merged.computeBoundingSphere();
      const mesh = new THREE.Mesh(merged, mat);
      mesh.castShadow = mesh.receiveShadow = true;
      const parts = new Set(list.map(x => x.userData.part));
      if (parts.size === 1 && list[0].userData.part) mesh.userData.part = list[0].userData.part;
      list.forEach(x => { parent.remove(x); x.geometry.dispose(); });
      parent.add(mesh);
    });
  }

  function create(THREE, opts) {
    THREE = THREE || root.THREE;
    const kit = root.GLSatModel.kit;
    const o = Object.assign({ stage: 0, fairing: 0, thrust: 1, quality: 'high', reduced: false }, opts || {});
    const hi = o.quality !== 'low', seg = n => (hi ? n : Math.max(8, n >> 1));
    const B = kit.bin(), L = LAYOUT, R = L.r;
    const group = new THREE.Group(); group.name = 'launcher-generic';

    /* ---------- textures: paint with panel lines, roll pattern, carbon weave, heat-tinted nozzle */
    function paintCanvas(len, roll) {
      const W = hi ? 1024 : 512, H = Math.round(W * len / (2 * Math.PI * R)), cv = kit.canvas(W, Math.max(64, Math.min(4096, H))), c = cv.getContext('2d');
      const h = cv.height, R2 = kit.rng(len * 100 | 0);
      c.fillStyle = '#EEEDE8'; c.fillRect(0, 0, W, h);
      for (let i = 0; i < 500; i++) { c.fillStyle = `rgba(90,85,80,${R2() * 0.025})`; c.fillRect(R2() * W, R2() * h, 4 + R2() * 60, 2 + R2() * 30); }
      c.strokeStyle = 'rgba(90,92,96,0.35)'; c.lineWidth = 1.5;
      const ring = 2.6 / len * h; for (let y = ring; y < h; y += ring) { c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke(); }
      [0.25, 0.75].forEach(u => { c.beginPath(); c.moveTo(W * u, 0); c.lineTo(W * u, h); c.stroke(); });
      if (roll) { // black and white roll pattern near the top (tracking cameras read the rotation)
        const y0 = h * 0.04, bh = h * 0.07;
        for (let q = 0; q < 4; q++) { c.fillStyle = q % 2 ? '#16181C' : '#EEEDE8'; c.fillRect(q * W / 4, y0, W / 4, bh); c.fillStyle = q % 2 ? '#EEEDE8' : '#16181C'; c.fillRect(q * W / 4, y0 + bh, W / 4, bh); }
      }
      // raceway shadow line (the cable tunnel is a separate mesh)
      c.fillStyle = 'rgba(60,60,64,0.25)'; c.fillRect(W * 0.5 - 3, 0, 6, h);
      return cv;
    }
    function carbonCanvas() {
      const cv = kit.canvas(256, 256), c = cv.getContext('2d');
      c.fillStyle = '#1A1B1E'; c.fillRect(0, 0, 256, 256);
      for (let y = 0; y < 256; y += 8) for (let x = 0; x < 256; x += 8) { const a = ((x + y) / 8) % 2 ? 0.07 : 0.02; c.fillStyle = `rgba(255,255,255,${a})`; c.fillRect(x, y, 8, 8); }
      return cv;
    }
    function nozzleCanvas() {
      const cv = kit.canvas(512, 256), c = cv.getContext('2d'), g = c.createLinearGradient(0, 0, 0, 256);
      g.addColorStop(0, '#2E2C2A'); g.addColorStop(0.35, '#5A4A3E'); g.addColorStop(0.6, '#4A4F66'); g.addColorStop(1, '#8A8C90');
      c.fillStyle = g; c.fillRect(0, 0, 512, 256);
      c.strokeStyle = 'rgba(0,0,0,0.25)'; c.lineWidth = 1; for (let x = 0; x < 512; x += 4) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, 256); c.stroke(); } // cooling tubes
      return cv;
    }
    const tex = {
      s1: B.add(kit.texture(THREE, paintCanvas(L.stage1.y1 - L.stage1.y0, true), { srgb: true })),
      s2: B.add(kit.texture(THREE, paintCanvas(L.stage2.y1 - L.stage2.y0, false), { srgb: true })),
      carbon: B.add(kit.texture(THREE, carbonCanvas(), { srgb: true, repeat: [24, 6] })),
      nozzle: B.add(kit.texture(THREE, nozzleCanvas(), { srgb: true })),
      fair: B.add(kit.texture(THREE, paintCanvas(L.fairing.y1 - L.fairing.y0, false), { srgb: true })),
    };
    const MAT = {
      s1: B.add(new THREE.MeshPhysicalMaterial({ map: tex.s1, roughness: 0.48, clearcoat: 0.25, clearcoatRoughness: 0.4 })),
      s2: B.add(new THREE.MeshPhysicalMaterial({ map: tex.s2, roughness: 0.48, clearcoat: 0.25, clearcoatRoughness: 0.4 })),
      fair: B.add(new THREE.MeshPhysicalMaterial({ map: tex.fair, roughness: 0.42, clearcoat: 0.35, clearcoatRoughness: 0.3, side: THREE.DoubleSide })),
      carbon: B.add(new THREE.MeshPhysicalMaterial({ map: tex.carbon, roughness: 0.35, metalness: 0.2, clearcoat: 0.8, clearcoatRoughness: 0.15 })),
      nozzle: B.add(new THREE.MeshStandardMaterial({ map: tex.nozzle, metalness: 0.85, roughness: 0.38, side: THREE.DoubleSide })),
      niobium: B.add(new THREE.MeshStandardMaterial({ color: 0x6E6A78, metalness: 1, roughness: 0.3, side: THREE.DoubleSide })),
      dark: B.add(new THREE.MeshStandardMaterial({ color: 0x24262B, metalness: 0.5, roughness: 0.5 })),
      alu: B.add(new THREE.MeshStandardMaterial({ color: 0xC7CBD0, metalness: 1, roughness: 0.32 })),
      gold: B.add(new THREE.MeshPhysicalMaterial({ color: 0xD9A441, metalness: 1, roughness: 0.32, clearcoat: 0.3 })),
      grey: B.add(new THREE.MeshStandardMaterial({ color: 0x9EA3A9, metalness: 0.6, roughness: 0.4 })),
    };
    function m(g, mat, parent, pos, rot) {
      const x = new THREE.Mesh(g, typeof mat === 'string' ? MAT[mat] : mat);
      if (pos) x.position.set(pos[0], pos[1], pos[2]);
      if (rot) x.rotation.set(rot[0], rot[1], rot[2]);
      x.castShadow = x.receiveShadow = true; parent.add(x); return x;
    }
    const cylG = (r0, r1, h, open) => B.add(new THREE.CylinderGeometry(r1, r0, h, seg(64), 1, !!open));
    function bell(rt, re, len, mat, parent, y) { // nozzle: throat rt at the top, exit re at the bottom
      const p = []; const N = 24;
      for (let i = 0; i <= N; i++) { const t = i / N, r = rt + (re - rt) * Math.pow(t, 0.62); p.push(new THREE.Vector2(r, -t * len)); }
      return m(B.add(new THREE.LatheGeometry(p, seg(48))), mat, parent, [0, y, 0]);
    }

    /* ---------- first stage */
    const s1 = new THREE.Group(); s1.name = 'stage1'; group.add(s1);
    const s1len = L.stage1.y1 - L.stage1.y0;
    m(cylG(R, R, s1len - 1.2), MAT.s1, s1, [0, 1.2 + (s1len - 1.2) / 2, 0]);
    m(cylG(R * 1.08, R, 1.2), 'dark', s1, [0, 0.6, 0]); // engine skirt
    m(B.add(new THREE.CircleGeometry(R * 1.08, seg(64))), 'dark', s1, [0, 0.001, 0], [Math.PI / 2, 0, 0]);
    // engines: one central and four around (generic cluster)
    bell(0.17, 0.42, 1.1, MAT.nozzle, s1, 0.05);
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; const n = bell(0.12, 0.3, 0.8, MAT.nozzle, s1, 0.03); n.position.x = Math.cos(a) * 0.62; n.position.z = Math.sin(a) * 0.62; }
    // raceway (cable tunnel) and two feed lines
    m(B.add(kit.roundedBox(THREE, 0.16, s1len - 2.4, 0.1, 0.03, 1)), MAT.s1, s1, [0, 1.6 + (s1len - 2.4) / 2, R + 0.03]);
    // interstage (carbon) belongs to the first stage: it falls with it and uncovers the second engine
    const isLen = L.interstage.y1 - L.interstage.y0;
    m(cylG(R, R, isLen, true), 'carbon', s1, [0, L.interstage.y0 + isLen / 2, 0]);
    m(B.add(new THREE.TorusGeometry(R, 0.025, 8, seg(64))), 'alu', s1, [0, L.interstage.y1, 0], [Math.PI / 2, 0, 0]);
    m(B.add(new THREE.TorusGeometry(R, 0.025, 8, seg(64))), 'alu', s1, [0, L.interstage.y0, 0], [Math.PI / 2, 0, 0]);
    m(B.add(new THREE.CircleGeometry(R * 0.99, seg(64))), 'dark', s1, [0, L.interstage.y0 + 0.01, 0], [-Math.PI / 2, 0, 0]); // dome top of stage 1

    /* ---------- second stage with its vacuum nozzle (hidden in the interstage until separation) */
    const s2 = new THREE.Group(); s2.name = 'stage2'; group.add(s2);
    const s2len = L.stage2.y1 - L.stage2.y0;
    m(cylG(R, R, s2len), MAT.s2, s2, [0, L.stage2.y0 + s2len / 2, 0]);
    m(B.add(new THREE.CircleGeometry(R, seg(64))), 'dark', s2, [0, L.stage2.y0, 0], [Math.PI / 2, 0, 0]);
    bell(0.14, 0.78, 1.85, MAT.niobium, s2, L.stage2.y0 - 0.05);
    m(B.add(new THREE.CylinderGeometry(0.2, 0.26, 0.3, seg(24))), 'grey', s2, [0, L.stage2.y0 - 0.02, 0]);

    /* ---------- payload adapter and a generic payload: dispenser with CubeSat deployers */
    const pay = new THREE.Group(); pay.name = 'payload'; s2.add(pay);
    const py = L.stage2.y1;
    m(cylG(0.85, 0.45, 0.6), 'alu', pay, [0, py + 0.3, 0]);
    m(B.add(kit.roundedBox(THREE, 1.1, 1.6, 1.1, 0.05, 2)), 'grey', pay, [0, py + 1.45, 0]);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) {
      const a = i * Math.PI / 2, d = 0.6;
      const dep = m(B.add(new THREE.BoxGeometry(0.42, 0.62, 0.16)), 'alu', pay, [Math.sin(a) * d, py + 1.05 + j * 0.78, Math.cos(a) * d], [0, a, 0]);
      dep.userData.part = 'payload';
      m(B.add(new THREE.BoxGeometry(0.36, 0.56, 0.01)), 'dark', pay, [Math.sin(a) * (d + 0.081), py + 1.05 + j * 0.78, Math.cos(a) * (d + 0.081)], [0, a, 0]);
    }
    m(B.add(new THREE.CylinderGeometry(0.3, 0.3, 0.3, seg(24))), 'gold', pay, [0, py + 2.4, 0]);

    /* ---------- fairing: two halves (lathe of a tangent ogive), hinged at their base */
    const F = L.fairing, fr = F.r;
    const prof = [new THREE.Vector2(R, 0), new THREE.Vector2(fr, 0.45), new THREE.Vector2(fr, 0.45 + F.cyl)];
    const noseLen = (F.y1 - F.y0) - 0.45 - F.cyl, rho = (fr * fr + noseLen * noseLen) / (2 * fr);
    for (let i = 1; i <= 24; i++) { const x = noseLen * i / 24, r = Math.sqrt(Math.max(0, rho * rho - x * x)) + fr - rho; prof.push(new THREE.Vector2(Math.max(0.001, r), 0.45 + F.cyl + x)); }
    const halves = [];
    [0, 1].forEach(h => {
      const hinge = new THREE.Group(); hinge.position.set(h ? -fr : fr, F.y0, 0); s2.add(hinge);
      const g = B.add(new THREE.LatheGeometry(prof, seg(48), h ? Math.PI : 0, Math.PI));
      const half = m(g, 'fair', hinge, [h ? fr : -fr, 0, 0]);
      half.userData.part = 'fairing';
      // separation rail along the edge
      halves.push({ hinge, side: h ? -1 : 1 });
    });
    m(B.add(new THREE.TorusGeometry(R, 0.03, 8, seg(64))), 'dark', s2, [0, F.y0, 0], [Math.PI / 2, 0, 0]);

    /* ---------- plumes (additive, procedural noise) */
    function plume(len, r0, r1, vac) {
      const mat = B.add(new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
        uniforms: { uTime: { value: 0 }, uK: { value: 1 }, uVac: { value: vac ? 1 : 0 } },
        vertexShader: 'varying vec2 vUv; varying vec3 vN; varying vec3 vV; void main(){ vUv = uv; vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position,1.0); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
        fragmentShader: 'uniform float uTime; uniform float uK; uniform float uVac; varying vec2 vUv; varying vec3 vN; varying vec3 vV;' +
          'float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }' +
          'float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }' +
          'void main(){ float t = 1.0 - vUv.y; float rim = pow(abs(dot(vN, vV)), 1.6);' +
          ' float fl = 0.75 + 0.25 * n(vec2(vUv.x * 12.0, t * 8.0 - uTime * 9.0));' +
          ' float dia = uVac > 0.5 ? 1.0 : 0.82 + 0.18 * smoothstep(0.55, 1.0, sin(t * 38.0));' +
          ' float a = rim * (1.0 - smoothstep(0.0, 1.0, t)) * fl * dia * uK;' +
          ' vec3 core = vec3(1.0, 0.93, 0.78), mid = vec3(1.0, 0.55, 0.18), tail = vec3(0.55, 0.22, 0.12);' +
          ' vec3 c = mix(core, mid, smoothstep(0.0, 0.25, t)); c = mix(c, tail, smoothstep(0.35, 1.0, t));' +
          ' if (uVac > 0.5) { c = mix(vec3(0.95,0.85,1.0), vec3(0.45,0.45,0.8), smoothstep(0.0, 0.8, t)); a *= 0.55; }' +
          ' gl_FragColor = vec4(c * a * 1.6, a); }',
      }));
      const g = B.add(new THREE.CylinderGeometry(r0, r1, len, seg(48), 24, true));
      g.translate(0, -len / 2, 0);
      const mesh = new THREE.Mesh(g, mat); mesh.renderOrder = 5; mesh.userData.noPick = true;
      return mesh;
    }
    const p1 = plume(16, 1.0, 2.6, false); p1.position.y = -0.9; s1.add(p1);
    const p2 = plume(12, 0.78, 3.4, true); p2.position.y = L.stage2.y0 - 1.9; s2.add(p2);

    /* ---------- fewer draw calls (v8): the fixed meshes of each moving part are merged by material. The first stage,
       the second stage, the payload and each fairing half keep their own group (they move, and pick() reads the names). */
    const before = countMeshes(group);
    [s1, s2, pay].forEach(g => mergeByMaterial(THREE, g, B));
    halves.forEach(h => mergeByMaterial(THREE, h.hinge, B));
    const after = countMeshes(group);

    /* ---------- state */
    const S = { stage: kit.track(clamp(o.stage, 0, 1), 'ui'), fairing: kit.track(clamp(o.fairing, 0, 1), 'ui'), thrust: kit.track(clamp(o.thrust, 0, 1), 'ui'), time: 0 };
    function apply() {
      const so = stageOffset(S.stage.x);
      s1.position.set(so.drift, so.drop, 0); s1.rotation.z = so.tumble;
      const fo = fairingOffset(S.fairing.x);
      halves.forEach(h => { h.hinge.rotation.z = -h.side * fo.angle; h.hinge.position.x = h.side * (fr + fo.out); });
      const t = S.thrust.x, k = S.stage.x;
      p1.material.uniforms.uK.value = t * Math.max(0, 1 - k * 4);
      p2.material.uniforms.uK.value = t * Math.max(0, (k - 0.6) / 0.4);
      p1.visible = p1.material.uniforms.uK.value > 0.01; p2.visible = p2.material.uniforms.uK.value > 0.01;
    }
    const inst = opt => (opt && opt.instant) || o.reduced;
    function update(dt) {
      let mv = S.stage.step(dt); mv = S.fairing.step(dt) || mv; mv = S.thrust.step(dt) || mv;
      if (!o.reduced && (p1.visible || p2.visible)) { S.time += dt; p1.material.uniforms.uTime.value = p2.material.uniforms.uTime.value = S.time; mv = true; }
      apply(); return mv;
    }
    function bounds(target, settled, bo) {
      const b = target || new THREE.Box3(); b.makeEmpty();
      const saved = settled ? [S.stage, S.fairing].map(t => [t, t.x]) : null;
      if (saved) { saved.forEach(([t]) => t.peek(t.target)); apply(); }
      group.updateMatrixWorld(true);
      const bb = new THREE.Box3(), core = bo && bo.core;
      group.traverse(x => {
        if (!x.isMesh || x.userData.noPick || !x.visible) return;
        if (core && x.parent === s1 && x.material && x.material.type === 'ShaderMaterial') return;
        if (!x.geometry.boundingBox) x.geometry.computeBoundingBox();
        b.union(bb.copy(x.geometry.boundingBox).applyMatrix4(x.matrixWorld));
      });
      if (saved) { saved.forEach(([t, x]) => t.peek(x)); apply(); }
      if (core && p1.visible && !b.isEmpty()) b.min.y = Math.min(b.min.y, -5); // keep the start of the plume in frame
      return b;
    }
    function pick(raycaster) {
      const hits = raycaster.intersectObject(group, true);
      for (const h of hits) {
        if (h.object.userData.noPick) continue;
        let x = h.object; while (x && !/stage|payload/.test(x.name)) x = x.parent;
        return { kind: 'part', id: x ? x.name : 'launcher' };
      }
      return null;
    }
    const api = {
      group, unitMeters: 1, generic: true, label: 'Lanceur générique à deux étages, unités en mètres',
      meshes: { before, after },
      view: { az: -0.45, el: 0.1, pad: 0.98 },
      setStage(k, opt) { S.stage.set(clamp(k, 0, 1), inst(opt)); apply(); return api; },
      setFairing(k, opt) { S.fairing.set(clamp(k, 0, 1), inst(opt)); apply(); return api; },
      setThrust(k, opt) { S.thrust.set(clamp(k, 0, 1), inst(opt)); apply(); return api; },
      setReduced(v) { o.reduced = !!v; },
      update, bounds, shadowBox() { return bounds(null, true, { core: true }); }, pick,
      dispose() { group.removeFromParent(); B.dispose(); },
    };
    apply();
    return api;
  }

  return { LAYOUT, stageOffset, fairingOffset, create };
});
