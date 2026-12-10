/* SenSpaceLab v7 — scene3d/ground.js : generic ground stations built in code for three.js r158 (lot A, agent A2).
 * Plan docs/11_refonte_v7.md §9.1 and §9.3 (4) ; contract docs/v7/contrats.md §8.1 (setStations, kind 'yagi' | 'dish').
 *
 *   const st = GLGroundModel.create(THREE, { kind: 'yagi'|'dish', minElDeg: 10, quality, reduced, sky: false, satellite: true, coneRadius: 10 })
 *   st.group                 THREE.Group, 1 unit = 1 m, Y up, north = -Z, east = +X (station frame)
 *   st.pointAt(azDeg, elDeg, { instant })   the rotator slews towards it (rate limited, azimuth range 0..450°)
 *   st.setSatellite(azDeg, elDeg) / st.setPass(f 0..1)   the demo satellite (generic CubeSat, enlarged) ; the antenna follows it
 *   st.setPassPath([{ az, el }])  the dashed arc follows a real pass (outils.html) instead of the demo arc
 *   st.setMinElevation(deg)  visibility cone ; st.contact (boolean): satellite above the mask AND antenna on target
 *   st.update(dt) -> moving ; st.pick(raycaster) ; st.bounds(box, settled, { core }) ; st.dispose()
 *
 * Pure helpers (also in Node, tests/unit/sat-model.test.js): azElToVector, slewStep, passAt, angleBetween.
 * Needs scene3d/sat.js loaded first (GLSatModel.kit and the demo CubeSat).
 */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GLGroundModel = api;
})(typeof self !== 'undefined' ? self : this, function (root) {
  'use strict';
  const D2R = Math.PI / 180;

  /* ====================================================================== pure part */

  /** Unit vector of a direction (azimuth from north, clockwise towards east ; elevation above the horizon), station frame. */
  function azElToVector(azDeg, elDeg) {
    const a = azDeg * D2R, e = elDeg * D2R;
    return [Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)];
  }
  /** Angle (deg) between two az/el directions. */
  function angleBetween(a, b) {
    const u = azElToVector(a.az, a.el), v = azElToVector(b.az, b.el);
    return Math.acos(Math.max(-1, Math.min(1, u[0] * v[0] + u[1] * v[1] + u[2] * v[2]))) / D2R;
  }
  /**
   * One rate-limited step of an az/el rotator. cur, tgt: { az, el } in degrees ; rate: { az, el } in deg/s.
   * The azimuth stays within [0, azMax] (450° on the common amateur rotators) and goes to the equivalent target
   * closest to the current position. Elevation within [0, elMax].
   */
  function slewStep(cur, tgt, rate, dt, lim) {
    const azMax = (lim && lim.azMax) || 450, elMax = (lim && lim.elMax) || 180;
    let t = ((tgt.az % 360) + 360) % 360;
    const options = [t - 360, t, t + 360].filter(x => x >= 0 && x <= azMax);
    t = options.reduce((best, x) => (Math.abs(x - cur.az) < Math.abs(best - cur.az) ? x : best), options[0]);
    const te = Math.max(0, Math.min(elMax, tgt.el));
    const mv = (c, g, r) => { const d = g - c, s = r * dt; return Math.abs(d) <= s ? g : c + Math.sign(d) * s; };
    return { az: mv(cur.az, t, rate.az), el: mv(cur.el, te, rate.el) };
  }
  /** Generic demo pass (not an orbit): azimuth sweeps az0 -> az1, elevation peaks at maxEl, starts and ends below the horizon. */
  function passAt(f, o) {
    o = Object.assign({ az0: 205, az1: 25, maxEl: 58, under: 8 }, o || {});
    f = Math.max(0, Math.min(1, Number(f) || 0));
    let daz = o.az1 - o.az0; if (daz > 180) daz -= 360; if (daz < -180) daz += 360;
    const s = 0.5 - 0.5 * Math.cos(Math.PI * f), g = f + 0.35 * (s - f); // azimuth moves fastest near culmination
    return { az: ((o.az0 + daz * g) % 360 + 360) % 360, el: (o.maxEl + o.under) * Math.sin(Math.PI * f) - o.under };
  }

  /* ====================================================================== three.js part */

  function create(THREE, opts) {
    THREE = THREE || root.THREE;
    const M = root.GLSatModel, kit = M.kit;
    const o = Object.assign({ kind: 'yagi', minElDeg: 10, quality: 'high', reduced: false, sky: false, satellite: true, coneRadius: 6, roof: true }, opts || {});
    const hi = o.quality !== 'low';
    const B = kit.bin();
    const group = new THREE.Group(); group.name = 'station-' + o.kind;
    const station = new THREE.Group(); group.add(station); // what the camera frames (core)
    const seg = n => (hi ? n : Math.max(6, Math.round(n / 2)));

    /* ---------- materials */
    const galv = B.add(kit.texture(THREE, kit.noiseCanvas(128, 128, 21, { base: 130, amp: 50, blobs: 40 }), { repeat: [1, 4] }));
    const brushed = B.add(kit.texture(THREE, kit.noiseCanvas(256, 64, 22, { base: 110, amp: 20, streak: 70 })));
    const concreteMap = B.add(kit.texture(THREE, kit.noiseCanvas(512, 512, 23, { base: 150, amp: 26, blobs: 70 }), { srgb: true, repeat: [2, 2] }));
    const MAT = {
      galv: B.add(new THREE.MeshStandardMaterial({ color: 0xA9ADB1, metalness: 0.9, roughness: 0.5, roughnessMap: galv })),
      alu: B.add(new THREE.MeshStandardMaterial({ color: 0xD3D7DC, metalness: 1, roughness: 0.3, roughnessMap: brushed })),
      paint: B.add(new THREE.MeshPhysicalMaterial({ color: 0xE6E5E0, metalness: 0, roughness: 0.42, clearcoat: 0.3, clearcoatRoughness: 0.4 })),
      greyPaint: B.add(new THREE.MeshStandardMaterial({ color: 0xBFC2C4, metalness: 0.15, roughness: 0.45 })),
      black: B.add(new THREE.MeshStandardMaterial({ color: 0x15171B, metalness: 0.1, roughness: 0.55 })),
      cable: B.add(new THREE.MeshStandardMaterial({ color: 0x0E0F11, metalness: 0, roughness: 0.38 })),
      concrete: B.add(new THREE.MeshStandardMaterial({ color: 0xB4AFA6, map: concreteMap, roughness: 0.92, metalness: 0 })),
      steel: B.add(new THREE.MeshStandardMaterial({ color: 0x8E9399, metalness: 1, roughness: 0.35 })),
      dark: B.add(new THREE.MeshStandardMaterial({ color: 0x3A3F46, metalness: 0.6, roughness: 0.4 })),
    };
    function m(g, mat, parent, pos, rot) {
      const x = new THREE.Mesh(g, typeof mat === 'string' ? MAT[mat] : mat);
      if (pos) x.position.set(pos[0], pos[1], pos[2]);
      if (rot) x.rotation.set(rot[0], rot[1], rot[2]);
      x.castShadow = true; x.receiveShadow = true;
      (parent || station).add(x); return x;
    }
    const cyl = (r, h, s) => B.add(new THREE.CylinderGeometry(r, r, h, s || seg(20)));
    const box = (w, h, d) => B.add(new THREE.BoxGeometry(w, h, d));
    const rbox = (w, h, d, r) => B.add(kit.roundedBox(THREE, w, h, d, r, 2));
    /** Tube between two points. */
    function rod(a, b, r, mat, parent, s) {
      const A = new THREE.Vector3(a[0], a[1], a[2]), Bv = new THREE.Vector3(b[0], b[1], b[2]), len = A.distanceTo(Bv);
      const x = m(cyl(r, len, s || seg(10)), mat, parent);
      x.position.copy(A).add(Bv).multiplyScalar(0.5);
      x.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), Bv.clone().sub(A).normalize());
      return x;
    }

    /* ---------- roof slab with a parapet (generic school roof) */
    const roofY = 0;
    let slabSize = 0;
    if (o.roof) {
      const S = slabSize = o.kind === 'dish' ? 8 : 6;
      const slab = m(rbox(S, 0.3, S, 0.03), 'concrete', station, [0, roofY - 0.15, 0]); slab.castShadow = false; slab.userData.floor = true;
      [[0, -1], [0, 1], [-1, 0], [1, 0]].forEach(([a, b]) => {
        const w = a === 0 ? S : 0.16, d = a === 0 ? 0.16 : S;
        m(rbox(w, 0.45, d, 0.02), 'concrete', station, [a * (S / 2 - 0.08), roofY + 0.225, b * (S / 2 - 0.08)]).userData.floor = true;
      });
    }

    /* ---------- rotating parts */
    const az = new THREE.Group(), el = new THREE.Group();
    let pivotY = 0, rate = { az: 30, el: 20 };
    const label = 'Station générique, unités en mètres, satellite agrandi';

    if (o.kind === 'yagi') {
      const mastH = 2.3;
      [0, 1, 2].forEach(i => { // tripod roof mount with ballast pads
        const a = i * 2 * Math.PI / 3 + 0.3, fx = Math.cos(a) * 0.75, fz = Math.sin(a) * 0.75;
        rod([fx, roofY + 0.02, fz], [0, roofY + 0.9, 0], 0.016, 'galv');
        m(box(0.2, 0.012, 0.2), 'galv', station, [fx, roofY + 0.006, fz]);
        m(rbox(0.34, 0.1, 0.34, 0.015), 'concrete', station, [fx, roofY + 0.05, fz]);
      });
      m(cyl(0.024, mastH, seg(20)), 'galv', station, [0, roofY + mastH / 2, 0]);
      m(rbox(0.12, 0.18, 0.08, 0.01), 'paint', station, [0, roofY + 1.55, 0.065]); // preamplifier box
      [1.45, 1.65].forEach(y => m(B.add(new THREE.TorusGeometry(0.03, 0.006, 6, 16)), 'steel', station, [0, roofY + y, 0], [Math.PI / 2, 0, 0]));
      const azY = roofY + mastH;
      m(cyl(0.085, 0.17, seg(32)), 'greyPaint', station, [0, azY + 0.085, 0]);
      m(cyl(0.07, 0.03, seg(32)), 'dark', station, [0, azY + 0.185, 0]);
      az.position.set(0, azY + 0.2, 0); station.add(az);
      m(cyl(0.02, 0.36, seg(16)), 'galv', az, [0, 0.18, 0]); // stub mast
      pivotY = azY + 0.2 + 0.42;
      m(rbox(0.24, 0.16, 0.13, 0.015), 'greyPaint', az, [0, 0.42, 0]);
      m(cyl(0.035, 0.27, seg(24)), 'dark', az, [0, 0.42, 0], [0, 0, Math.PI / 2]);
      el.position.set(0, 0.42, 0); az.add(el);
      m(cyl(0.019, 1.9, seg(16)), 'alu', el, [0, 0, 0], [0, 0, Math.PI / 2]); // crossboom
      // two cross-polarised Yagis: 2 m band (left, long elements) and 70 cm band (right, short elements)
      const eg = cyl(0.0035, 1, seg(8));
      function yagi(x, lambda, n, boomLen) {
        const g = new THREE.Group(); g.position.set(x, 0, 0); el.add(g);
        const zc = -boomLen * 0.12;
        m(box(0.022, 0.022, boomLen), 'alu', g, [0, 0, zc]);
        m(box(0.1, 0.1, 0.012), 'alu', g, [0, 0, 0]); // mounting plate
        m(B.add(new THREE.BoxGeometry(0.03, 0.03, 0.03)), 'black', g, [0, 0, zc - boomLen / 2]); // end cap
        const z0 = zc + boomLen * 0.47, step = (boomLen * 0.92) / (n - 1);
        const xg = new THREE.Group(); xg.rotation.z = Math.PI / 4; g.add(xg); // X configuration
        let feedZ = 0;
        for (let i = 0; i < n; i++) {
          const z = z0 - i * step;
          const len = lambda * (i === 0 ? 0.51 : i === 1 ? 0.47 : 0.445 - 0.005 * (i - 2));
          [0, Math.PI / 2].forEach(r => { const e1 = m(eg, 'alu', xg, [0, 0, z], [0, 0, r + Math.PI / 2]); e1.scale.set(1, len, 1); });
          m(box(0.036, 0.036, 0.026), 'black', xg, [0, 0, z]); // insulator block
          if (i === 1) { feedZ = z; m(rbox(0.07, 0.07, 0.05, 0.008), 'black', xg, [0.05, 0.05, z]); }
        }
        // coax from the feed back to the mast, with a drip loop
        const pts = [new THREE.Vector3(x + 0.035, 0.03, feedZ), new THREE.Vector3(x + 0.02, 0.02, 0.06), new THREE.Vector3(x * 0.6, -0.06, 0.08), new THREE.Vector3(x * 0.15, -0.26, 0.07), new THREE.Vector3(0.03, -0.43, 0.04)];
        m(B.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 48, 0.006, 8, false)), 'cable', el);
        return g;
      }
      yagi(-0.9, 2.07, 6, 1.7);
      yagi(0.9, 0.69, 12, 1.4);
      rate = { az: 40, el: 30 };
    } else {
      const Dm = 2.4, f = 0.96, R = Dm / 2, depth = R * R / (4 * f);
      m(rbox(1.3, 0.4, 1.3, 0.04), 'concrete', station, [0, roofY + 0.2, 0]);
      [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([a, b]) => m(cyl(0.025, 0.05, 8), 'steel', station, [a * 0.38, roofY + 0.425, b * 0.38]));
      m(cyl(0.42, 0.04, seg(40)), 'greyPaint', station, [0, roofY + 0.42, 0]);
      const pedH = 1.25;
      m(B.add(new THREE.CylinderGeometry(0.2, 0.26, pedH, seg(40))), 'paint', station, [0, roofY + 0.44 + pedH / 2, 0]);
      m(rbox(0.26, 0.36, 0.1, 0.01), 'paint', station, [0, roofY + 0.9, 0.235]); // service hatch
      const azY = roofY + 0.44 + pedH;
      m(cyl(0.3, 0.12, seg(48)), 'greyPaint', station, [0, azY + 0.06, 0]); // azimuth bearing
      az.position.set(0, azY + 0.12, 0); station.add(az);
      m(rbox(0.7, 0.1, 0.5, 0.02), 'paint', az, [0, 0.05, 0]);
      const yokeH = 0.75;
      [-1, 1].forEach(s => {
        m(rbox(0.09, yokeH, 0.32, 0.02), 'paint', az, [s * 0.36, 0.1 + yokeH / 2, 0]);
        m(cyl(0.09, 0.08, seg(28)), 'greyPaint', az, [s * 0.42, 0.1 + yokeH - 0.08, 0], [0, 0, Math.PI / 2]);
      });
      pivotY = azY + 0.12 + 0.1 + yokeH - 0.08;
      el.position.set(0, 0.1 + yokeH - 0.08, 0); az.add(el);
      m(cyl(0.045, 0.78, seg(20)), 'steel', el, [0, 0, 0], [0, 0, Math.PI / 2]); // elevation axis
      // reflector frame: opening towards -Z (local)
      const refl = new THREE.Group(); refl.rotation.x = -Math.PI / 2; refl.position.set(0, 0, -0.3); el.add(refl);
      const N = hi ? 40 : 20, prof = [], back = [];
      for (let i = 0; i <= N; i++) { const r = (i / N) * R, y = r * r / (4 * f); prof.push(new THREE.Vector2(Math.max(0.0001, r), y)); back.push(new THREE.Vector2(Math.max(0.0001, r), y - 0.025)); }
      // panel seams and rivets: canvas mapped on the lathe UVs (u around, v from the centre to the rim)
      const sc = kit.canvas(1024, 256), c = sc.getContext('2d');
      c.fillStyle = '#ecebe6'; c.fillRect(0, 0, 1024, 256);
      const R2 = kit.rng(5); for (let i = 0; i < 900; i++) { c.fillStyle = `rgba(60,55,50,${R2() * 0.03})`; c.fillRect(R2() * 1024, R2() * 256, 2 + R2() * 18, 2 + R2() * 18); }
      c.strokeStyle = 'rgba(70,70,70,0.5)'; c.lineWidth = 2;
      for (let i = 0; i < 16; i++) { const x = i * 64; c.beginPath(); c.moveTo(x, 256 * 0.3); c.lineTo(x, 256); c.stroke(); }
      [0.3, 0.64].forEach(v => { c.beginPath(); c.moveTo(0, 256 * v); c.lineTo(1024, 256 * v); c.stroke(); });
      c.fillStyle = 'rgba(80,80,80,0.6)'; for (let i = 0; i < 16; i++) for (let k = 0; k < 6; k++) { c.beginPath(); c.arc(i * 64 + 6, 256 * (0.36 + k * 0.11), 1.6, 0, 7); c.fill(); }
      const seamMap = B.add(kit.texture(THREE, sc, { srgb: true }));
      // lathe normals point to the convex side: the concave inside is drawn with BackSide
      const front = B.add(new THREE.MeshPhysicalMaterial({ color: 0xFFFFFF, map: seamMap, roughness: 0.6, metalness: 0, clearcoat: 0.15, side: THREE.BackSide }));
      m(B.add(new THREE.LatheGeometry(prof, seg(96))), front, refl);
      m(B.add(new THREE.LatheGeometry(back, seg(96))), MAT.greyPaint, refl);
      m(B.add(new THREE.TorusGeometry(R, 0.022, 10, seg(96))), 'paint', refl, [0, depth - 0.012, 0], [Math.PI / 2, 0, 0]);
      m(cyl(0.2, 0.22, seg(32)), 'paint', refl, [0, -0.13, 0]); // hub
      const ribs = hi ? 12 : 8;
      for (let i = 0; i < ribs; i++) {
        const a = i / ribs * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a), p = [];
        for (let k = 0; k <= 6; k++) { const r = 0.18 + (R - 0.2) * k / 6; p.push([ca * r, r * r / (4 * f) - 0.045 - (1 - k / 6) * 0.08, sa * r]); }
        for (let k = 0; k < 6; k++) rod(p[k], p[k + 1], 0.016, 'greyPaint', refl, 6);
        rod([ca * 0.2, -0.22, sa * 0.2], p[4], 0.01, 'greyPaint', refl, 6);
      }
      m(B.add(new THREE.TorusGeometry(R * 0.62, 0.014, 6, seg(64))), 'greyPaint', refl, [0, (R * 0.62) ** 2 / (4 * f) - 0.06, 0], [Math.PI / 2, 0, 0]);
      m(rbox(0.5, 0.22, 0.2, 0.02), 'dark', el, [0, -0.06, 0.44]); // counterweight
      rod([0, 0, 0.05], [0, -0.04, 0.36], 0.03, 'steel', el, 10);
      // quadripod and feed horn at the focus
      [0, 1, 2, 3].forEach(i => { const a = (i + 0.5) * Math.PI / 2; rod([Math.cos(a) * R * 0.97, depth - 0.01, Math.sin(a) * R * 0.97], [Math.cos(a) * 0.05, f - 0.1, Math.sin(a) * 0.05], 0.014, 'paint', refl, 8); });
      m(cyl(0.075, 0.22, seg(28)), 'greyPaint', refl, [0, f + 0.02, 0]);
      m(B.add(new THREE.CylinderGeometry(0.075, 0.13, 0.16, seg(28), 1, true)), 'greyPaint', refl, [0, f - 0.15, 0]);
      m(B.add(new THREE.CircleGeometry(0.13, seg(28))), 'black', refl, [0, f - 0.229, 0], [Math.PI / 2, 0, 0]);
      m(B.add(new THREE.SphereGeometry(0.08, seg(24), 8, 0, Math.PI * 2, 0, Math.PI / 2)), 'paint', refl, [0, f + 0.13, 0]);
      rate = { az: 25, el: 20 };
    }
    const boresight = new THREE.Vector3(0, pivotY, 0);

    /* ---------- visibility cone above the elevation mask, sky rings, demo pass path */
    const NIGHT = { real: 0x6FD3E8, line: 0x3B4A63, text2: 0xA7ADB8 };
    const cone = new THREE.Group(); cone.position.copy(boresight); group.add(cone);
    const coneMat = B.add(new THREE.MeshBasicMaterial({ color: NIGHT.real, transparent: true, opacity: 0.05, side: THREE.DoubleSide, depthWrite: false }));
    const capMat = B.add(new THREE.MeshBasicMaterial({ color: NIGHT.real, transparent: true, opacity: 0.05, side: THREE.FrontSide, depthWrite: false })); // seen from outside only
    const rimMat = B.add(new THREE.LineBasicMaterial({ color: NIGHT.real, transparent: true, opacity: 0.55, depthWrite: false }));
    const dashMat = B.add(new THREE.LineDashedMaterial({ color: NIGHT.text2, dashSize: 0.12, gapSize: 0.12, transparent: true, opacity: 0.22, depthWrite: false }));
    const pathMat = B.add(new THREE.LineDashedMaterial({ color: 0xECEAE4, dashSize: 0.06, gapSize: 0.12, transparent: true, opacity: 0.6, depthWrite: false }));
    let coneObjs = [];
    const Rc = o.coneRadius;
    const circlePts = (r, y, n) => { const p = []; for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2; p.push(new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r)); } return p; };
    function line(pts, mat) { const g = new THREE.BufferGeometry().setFromPoints(pts); const l = new THREE.Line(g, mat); l.computeLineDistances(); l.userData.noPick = true; return l; }
    function buildCone() {
      coneObjs.forEach(x => { cone.remove(x); x.geometry.dispose(); });
      coneObjs = [];
      const e = Math.max(0, o.minElDeg) * D2R, rr = Rc * Math.cos(e), hh = Math.max(0.001, Rc * Math.sin(e));
      const cap = new THREE.Mesh(new THREE.SphereGeometry(Rc, seg(64), seg(16), 0, Math.PI * 2, 0, Math.PI / 2 - e), capMat); // sky region heard by the station
      cap.userData.noPick = true; cap.renderOrder = 1; coneObjs.push(cap);
      const cg = new THREE.ConeGeometry(rr, hh, seg(64), 1, true); cg.rotateX(Math.PI); cg.translate(0, hh / 2, 0); // the mask cone
      const cm = new THREE.Mesh(cg, coneMat); cm.userData.noPick = true; coneObjs.push(cm);
      coneObjs.push(line(circlePts(rr, hh, seg(128)), rimMat));
      [30, 60].forEach(d => { const a = d * D2R; if (a > e) coneObjs.push(line(circlePts(Rc * Math.cos(a), Rc * Math.sin(a), seg(96)), dashMat)); });
      for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; coneObjs.push(line([new THREE.Vector3(0, 0, 0), new THREE.Vector3(Math.cos(a) * rr, hh, Math.sin(a) * rr)], dashMat)); }
      coneObjs.forEach(x => cone.add(x));
    }
    buildCone();
    const pathPts = []; for (let i = 0; i <= 80; i++) { const p = passAt(i / 80), v = azElToVector(p.az, p.el); pathPts.push(new THREE.Vector3(v[0] * Rc * 0.92, v[1] * Rc * 0.92, v[2] * Rc * 0.92)); }
    const path = line(pathPts, pathMat); cone.add(path); B.add(path.geometry);
    /** Replaces the demo arc by a real pass: [{ az, el }] in degrees (points below -3° are dropped). The old geometry is
     *  freed, the new one joins the bin (dispose). Without enough points (fewer than 2 above -3°), back to the demo arc. */
    function setPassPath(list) {
      const src = (list || []).filter(q => q && isFinite(q.az) && isFinite(q.el) && q.el >= -3);
      const pts = src.length >= 2 ? src.map(q => { const v = azElToVector(q.az, q.el); return new THREE.Vector3(v[0] * Rc * 0.92, v[1] * Rc * 0.92, v[2] * Rc * 0.92); }) : pathPts;
      const old = path.geometry;
      path.geometry = B.add(new THREE.BufferGeometry().setFromPoints(pts));
      path.computeLineDistances();
      old.dispose();
      return api;
    }

    /* ---------- demo satellite (generic CubeSat, enlarged on purpose) and the contact line */
    let sat = null;
    const satHolder = new THREE.Group(); cone.add(satHolder);
    if (o.satellite && M) {
      sat = M.create(THREE, { size: '1U', quality: 'low', antennas: 1 });
      sat.group.scale.setScalar(0.1 * 5); // model units are 0.1 m: drawn five times larger than real, so it can be seen
      satHolder.add(sat.group);
    }
    const linkMat = B.add(new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { uTime: { value: 0 }, uOn: { value: 0 }, uLen: { value: 10 }, uOff: { value: new THREE.Color(NIGHT.line) }, uCol: { value: new THREE.Color(NIGHT.real) } },
      vertexShader: 'varying float vT; void main(){ vT = uv.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'uniform float uTime; uniform float uOn; uniform float uLen; uniform vec3 uOff; uniform vec3 uCol; varying float vT;' +
        'void main(){ float d = fract(vT * uLen * 2.2 + uTime * 1.6); float dash = step(0.45, d);' +
        ' vec3 c = mix(uOff, uCol, uOn); float a = mix(0.5 * step(0.5, fract(vT * uLen * 3.0)), 0.35 + 0.65 * dash, uOn);' +
        ' gl_FragColor = vec4(c, a); }',
    }));
    const link = new THREE.Mesh(B.add(new THREE.CylinderGeometry(1, 1, 1, 8, 1, true)), linkMat); link.userData.noPick = true; link.renderOrder = 3; cone.add(link);

    /* ---------- state */
    const st = { cur: { az: 0, el: 20 }, tgt: { az: 0, el: 20 }, satAz: 0, satEl: 20, time: 0, on: 0, contact: false, followSat: true };
    const up = new THREE.Vector3(0, 1, 0), tmp = new THREE.Vector3();
    function apply() {
      az.rotation.y = -st.cur.az * D2R;
      el.rotation.x = st.cur.el * D2R;
      const v = azElToVector(st.satAz, st.satEl), r = Rc * 0.92;
      satHolder.position.set(v[0] * r, v[1] * r, v[2] * r);
      satHolder.visible = st.satEl > -3;
      if (sat) sat.group.rotation.set(0.4, st.satAz * D2R * 0.5, 0.25);
      const err = angleBetween(st.cur, { az: st.satAz, el: st.satEl });
      st.contact = st.satEl >= o.minElDeg && err < 6;
      const len = satHolder.position.length();
      link.position.copy(satHolder.position).multiplyScalar(0.5);
      link.quaternion.setFromUnitVectors(up, tmp.copy(satHolder.position).normalize());
      const w = 0.01 + 0.008 * st.on;
      link.scale.set(w, len, w);
      link.visible = satHolder.visible;
      linkMat.uniforms.uLen.value = len;
      linkMat.uniforms.uOn.value = st.on;
      coneMat.opacity = 0.035 + 0.05 * st.on; capMat.opacity = coneMat.opacity;
      rimMat.opacity = 0.4 + 0.5 * st.on;
    }
    const instantly = opt => (opt && opt.instant) || o.reduced;
    function pointAt(a, e, opt) { st.tgt = { az: a, el: e }; st.followSat = false; if (instantly(opt)) st.cur = slewStep(st.cur, st.tgt, { az: 1e6, el: 1e6 }, 1); apply(); return api; }
    function setSatellite(a, e, opt) {
      st.satAz = a; st.satEl = e;
      if (st.followSat) st.tgt = { az: a, el: Math.max(0, e) };
      if (instantly(opt)) { st.cur = slewStep(st.cur, st.tgt, { az: 1e6, el: 1e6 }, 1); apply(); st.on = st.contact ? 1 : 0; }
      apply(); return api;
    }
    function setPass(f, opt) { const p = passAt(f); st.followSat = true; return setSatellite(p.az, p.el, opt); }
    function update(dt) {
      let moving = false;
      const n = slewStep(st.cur, st.tgt, rate, dt);
      if (Math.abs(n.az - st.cur.az) > 1e-6 || Math.abs(n.el - st.cur.el) > 1e-6) moving = true;
      st.cur = n;
      apply();
      const want = st.contact ? 1 : 0;
      if (o.reduced) st.on = want;
      else if (st.on !== want) { st.on += Math.sign(want - st.on) * Math.min(Math.abs(want - st.on), dt / 0.24); moving = true; }
      if (st.on > 0 && !o.reduced) { st.time += dt; linkMat.uniforms.uTime.value = st.time; moving = true; }
      apply();
      return moving;
    }
    function pick(raycaster) {
      const hits = raycaster.intersectObject(group, true);
      for (const h of hits) {
        if (h.object.userData.noPick || h.object.userData.floor) continue;
        let x = h.object, inSat = false;
        while (x) { if (sat && x === sat.group) inSat = true; x = x.parent; }
        return inSat ? { kind: 'sat', id: 'demo' } : { kind: 'station', id: o.kind };
      }
      return null;
    }
    function bounds(target, settled, bo) {
      const b = target || new THREE.Box3(); b.makeEmpty();
      const core = bo && bo.core;
      group.updateMatrixWorld(true);
      const bb = new THREE.Box3();
      (core ? station : group).traverse(x => {
        if (!x.isMesh || x.userData.noPick || !x.visible || (core && x.userData.floor)) return;
        if (!x.geometry.boundingBox) x.geometry.computeBoundingBox();
        b.union(bb.copy(x.geometry.boundingBox).applyMatrix4(x.matrixWorld));
      });
      if (core && !(bo && bo.stationOnly)) { const c = group.localToWorld(boresight.clone()); b.expandByPoint(c.clone().add(new THREE.Vector3(-Rc * 0.55, 0, -Rc * 0.55))); b.expandByPoint(c.clone().add(new THREE.Vector3(Rc * 0.55, Rc * 0.8, Rc * 0.55))); }
      return b;
    }
    function shadowBox() { const b = bounds(null, true, { core: true, stationOnly: true }); b.expandByScalar(0.4); if (slabSize) { b.min.x = Math.min(b.min.x, -slabSize / 2); b.max.x = Math.max(b.max.x, slabSize / 2); b.min.z = Math.min(b.min.z, -slabSize / 2); b.max.z = Math.max(b.max.z, slabSize / 2); b.min.y = Math.min(b.min.y, -0.3); } return b; }
    function dispose() {
      group.removeFromParent();
      coneObjs.forEach(x => x.geometry.dispose());
      if (sat) sat.dispose();
      B.dispose();
    }

    /* ---------- sky dome and distant ground (bench only, sky: true) */
    if (o.sky) {
      const skyMat = B.add(new THREE.ShaderMaterial({
        side: THREE.BackSide, depthWrite: false,
        uniforms: { uSun: { value: new THREE.Vector3(0.62, 0.06, 0.78).normalize() } },
        vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
        fragmentShader: 'uniform vec3 uSun; varying vec3 vD;' +
          'void main(){ float h = vD.y; vec3 zen = vec3(0.035,0.045,0.075); vec3 hor = vec3(0.17,0.2,0.29);' +
          ' vec3 c = mix(hor, zen, pow(clamp(h,0.0,1.0), 0.45)); float s = max(dot(normalize(vec3(vD.x,max(vD.y,0.0),vD.z)), uSun), 0.0);' +
          ' c += vec3(0.32,0.18,0.10) * pow(s, 6.0) * (1.0 - smoothstep(0.0, 0.35, h));' +
          ' if (h < 0.0) c = mix(vec3(0.04,0.042,0.05), hor * 0.7, exp(h * 30.0));' +
          ' gl_FragColor = vec4(c, 1.0); }',
      }));
      const skyM = new THREE.Mesh(B.add(new THREE.SphereGeometry(300, 32, 16)), skyMat); skyM.userData.noPick = true; skyM.renderOrder = -1; group.add(skyM);
      const gc = kit.canvas(256, 256), g2 = gc.getContext('2d'), grd = g2.createRadialGradient(128, 128, 10, 128, 128, 128);
      grd.addColorStop(0, '#2a2a2c'); grd.addColorStop(0.5, '#1b1c20'); grd.addColorStop(1, '#2a3042'); g2.fillStyle = grd; g2.fillRect(0, 0, 256, 256);
      const gm = B.add(new THREE.MeshStandardMaterial({ map: B.add(kit.texture(THREE, gc, { srgb: true })), roughness: 1 }));
      const groundM = new THREE.Mesh(B.add(new THREE.CircleGeometry(280, 48)), gm); groundM.rotation.x = -Math.PI / 2; groundM.position.y = -3; groundM.userData.noPick = true; group.add(groundM);
    }

    const api = {
      group, kind: o.kind, label, unitMeters: 1, generic: true,
      view: o.kind === 'yagi' ? { az: -2.5, el: 0.16, pad: 0.78 } : { az: -2.3, el: 0.16, pad: 0.78 },
      pointAt, setSatellite, setPass, setPassPath,
      setMinElevation(d) { o.minElDeg = Math.max(0, Math.min(45, Number(d) || 0)); buildCone(); apply(); return api; },
      get contact() { return st.contact; },
      get pointing() { return { az: st.cur.az, el: st.cur.el }; },
      get boresight() { return group.localToWorld(boresight.clone()); },
      setReduced(v) { o.reduced = !!v; },
      update, pick, bounds, shadowBox, dispose, satellite: sat,
    };
    apply();
    return api;
  }

  return { azElToVector, angleBetween, slewStep, passAt, create };
});
