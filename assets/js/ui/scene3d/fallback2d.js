/* SenSpaceLab v7 — scene3d/fallback2d.js : the 2D fallback of GLScene (lot A, agent A1). Plan §9.1, §9.2 A5.
 * Used when WebGL is missing or lost, or when the device is too slow even at the lowest quality. Same model, same
 * camera rig, same projection (perspective, 36° vertical field) as the 3D backend, so labels, picking and flights
 * behave the same. Drawn with Canvas 2D: the Earth (Blue Marble 1 024 px, Black Marble when loaded) is ray-cast per
 * pixel at a reduced resolution and cached while neither the camera nor the Sun move; orbits, tracks, trails,
 * stations, contact lines and the visibility circle are vector strokes with the status dash patterns.
 */
(function (root) {
  'use strict';
  const NS = root.GLScene3D = root.GLScene3D || {};
  const DASH = { solid: [], dashed: [4, 3], dotted: [1.5, 3] };
  const STATUS = { real: ['--n-real', '#6FD3E8', 'solid', 1], ended: ['--n-real', '#6FD3E8', 'solid', 0.6], announced: ['--n-announced', '#F0B54A', 'dashed', 1], imagined: ['--n-imagined', '#C59BFF', 'dotted', 1], mine: ['--n-mine', '#F4917A', 'solid', 1], recon: ['--n-text-2', '#A7ADB8', 'solid', 0.9] };
  const TAN = Math.tan(18 * Math.PI / 180);
  const reduced = () => (root.GLMotion ? GLMotion.reduced() : document.documentElement.dataset.motion === 'reduced') || document.documentElement.classList.contains('static');

  function imageData(uri) {
    return new Promise(res => {
      if (!uri) return res(null);
      const img = new Image(); img.src = uri;
      img.decode().then(() => { const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0); res(x.getImageData(0, 0, c.width, c.height)); }, () => res(null));
    });
  }

  function create(view) {
    const O = NS.orbit, el = view.el;
    const css = (n, fb) => { const v = getComputedStyle(el).getPropertyValue(n).trim(); return /^#|^rgb/.test(v) ? v : fb; };
    const col = {}; Object.keys(STATUS).forEach(k => { col[k] = css(STATUS[k][0], STATUS[k][1]); });
    const text = css('--n-text', '#ECEAE4'), accent = css('--n-accent', '#7FB2FF'), night = css('--night', '#0A0D14');
    const cv = document.createElement('canvas'); cv.className = 'gl-scene-2d'; cv.setAttribute('aria-hidden', 'true');
    view.stage.insertBefore(cv, view.stage.firstChild);
    const g = cv.getContext('2d');
    let W = 1, H = 1, PR = 1, day = null, nite = null, earthCv = document.createElement('canvas'), earthKey = '';
    imageData((root.GL_TEX || {}).day1k || (root.GL_TEX || {}).earthDay).then(d => { day = d; earthKey = ''; view.invalidate(); });
    if (view.model.earth.night !== false && (root.GL_TEX || {}).night) imageData(root.GL_TEX.night).then(d => { nite = d; earthKey = ''; view.invalidate(); });
    const stars = NS.stars ? NS.stars.catalog(1600) : [];
    let cam = null, sun = [1, 0, 0], gm = 0, orbits = new Map(), P = null, ms = 0;

    function basis() {
      const c = cam.p, d = Math.hypot(...c), f = c.map(x => -x / d);
      let r = [f[1] * 0 - f[2] * 1, f[2] * 0 - f[0] * 0, f[0] * 1 - f[1] * 0]; // f x up(0,1,0)
      const rl = Math.hypot(...r) || 1; r = r.map(x => x / rl);
      const u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
      return { f, r, u };
    }
    function project(w) {
      const B = cam.B, c = cam.p, d = [w[0] - c[0], w[1] - c[1], w[2] - c[2]];
      const z = d[0] * B.f[0] + d[1] * B.f[1] + d[2] * B.f[2];
      if (z <= 1e-4) return { x: -1e4, y: -1e4, front: false };
      const asp = W / H, x = (d[0] * B.r[0] + d[1] * B.r[1] + d[2] * B.r[2]) / (z * TAN * asp), y = (d[0] * B.u[0] + d[1] * B.u[1] + d[2] * B.u[2]) / (z * TAN);
      // occlusion by the unit sphere
      const a = d[0] * d[0] + d[1] * d[1] + d[2] * d[2], b = 2 * (c[0] * d[0] + c[1] * d[1] + c[2] * d[2]), cc = c[0] * c[0] + c[1] * c[1] + c[2] * c[2] - 0.994, disc = b * b - 4 * a * cc;
      let occ = false; if (view.model.earth.visible !== false && disc > 0) { const t1 = (-b - Math.sqrt(disc)) / (2 * a); occ = t1 > 0 && t1 < 0.999; }
      return { x: (x * 0.5 + 0.5) * W + cam.sx * W, y: (-y * 0.5 + 0.5) * H + cam.sy * H, front: !occ, inView: true };
    }
    const eciW = v => O.toThree(O.eciToEcef(v, gm), 1 / O.RE);

    function drawEarth() {
      const B = cam.B, c = cam.p, dist = Math.hypot(...c);
      const rad = Math.asin(Math.min(1, 1 / dist)), pxR = Math.tan(rad) / TAN * H / 2 * 1.02;
      const ctr = project([0, 0, 0]);
      const size = Math.min(2 * pxR + 4, 2 * Math.max(W, H));
      const res = Math.max(64, Math.min(view.dragging ? 160 : 340, Math.round(size)));
      const key = [res, c.map(x => x.toFixed(3)), sun.map(x => x.toFixed(3)), cam.sx, cam.sy, W, H, !!day, !!nite, view.model.earth.terminator].join('|');
      if (key !== earthKey) {
        earthKey = key;
        earthCv.width = earthCv.height = res;
        const x = earthCv.getContext('2d'), id = x.createImageData(res, res), D = id.data;
        const asp = W / H, x0 = ctr.x - size / 2, y0 = ctr.y - size / 2;
        const term = view.model.earth.terminator !== false;
        for (let j = 0; j < res; j++) for (let i = 0; i < res; i++) {
          const px = x0 + (i + 0.5) / res * size, py = y0 + (j + 0.5) / res * size;
          const nx = ((px - cam.sx * W) / W) * 2 - 1, ny = -(((py - cam.sy * H) / H) * 2 - 1);
          const dx = B.f[0] + B.r[0] * nx * TAN * asp + B.u[0] * ny * TAN, dy = B.f[1] + B.r[1] * nx * TAN * asp + B.u[1] * ny * TAN, dz = B.f[2] + B.r[2] * nx * TAN * asp + B.u[2] * ny * TAN;
          const a = dx * dx + dy * dy + dz * dz, b = 2 * (c[0] * dx + c[1] * dy + c[2] * dz), cc = dist * dist - 1, disc = b * b - 4 * a * cc;
          const k = (j * res + i) * 4;
          if (disc < 0) { D[k + 3] = 0; continue; }
          const t = (-b - Math.sqrt(disc)) / (2 * a), n = [c[0] + t * dx, c[1] + t * dy, c[2] + t * dz];
          const lat = Math.asin(Math.max(-1, Math.min(1, n[1]))), lon = Math.atan2(-n[2], n[0]);
          const ndl = term ? n[0] * sun[0] + n[1] * sun[1] + n[2] * sun[2] : 0.7;
          const lit = Math.min(1, Math.max(0, (ndl + 0.07) / 0.16));
          let r = 4, gg = 10, bb = 26;
          if (day) { const u = Math.min(day.width - 1, ((lon / (2 * Math.PI) + 0.5) * day.width) | 0), v = Math.min(day.height - 1, ((0.5 - lat / Math.PI) * day.height) | 0), s = (v * day.width + u) * 4; r = day.data[s]; gg = day.data[s + 1]; bb = day.data[s + 2]; }
          const dif = Math.pow(Math.max(0, ndl), 0.6) * 1.08 * lit + 0.03;
          let R = r * dif, G = gg * dif, Bc = bb * dif;
          if (nite && lit < 1) { const u = Math.min(nite.width - 1, ((lon / (2 * Math.PI) + 0.5) * nite.width) | 0), v = Math.min(nite.height - 1, ((0.5 - lat / Math.PI) * nite.height) | 0), s = (v * nite.width + u) * 4; const kk = (1 - lit) * 1.2; R += nite.data[s] * kk; G += nite.data[s + 1] * kk; Bc += nite.data[s + 2] * kk; }
          const mu = Math.max(0, -(n[0] * dx + n[1] * dy + n[2] * dz) / Math.sqrt(a)), fr = Math.pow(1 - mu, 3) * Math.min(1, Math.max(0, (ndl + 0.2) / 0.5)) * 0.8;
          D[k] = Math.min(255, R * (1 - fr) + 80 * fr); D[k + 1] = Math.min(255, G * (1 - fr) + 145 * fr); D[k + 2] = Math.min(255, Bc * (1 - fr) + 255 * fr); D[k + 3] = 255;
        }
        x.putImageData(id, 0, 0);
        earthCv._pos = [x0, y0, size];
      }
      const [ex0, ey0, esz] = earthCv._pos;
      // atmosphere glow
      const gr = g.createRadialGradient(ctr.x, ctr.y, pxR * 0.98, ctr.x, ctr.y, pxR * 1.07);
      gr.addColorStop(0, 'rgba(90,150,255,0.55)'); gr.addColorStop(1, 'rgba(90,150,255,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(ctr.x, ctr.y, pxR * 1.08, 0, 6.2832); g.fill();
      g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
      g.drawImage(earthCv, ex0, ey0, esz, esz);
    }
    function poly(points, color, width, dash, alpha, shadowAware) {
      g.strokeStyle = color; g.lineWidth = width; g.setLineDash(DASH[dash] || []); g.lineJoin = 'round'; g.lineCap = 'round';
      let prev = null;
      for (let i = 0; i < points.length; i += 3) {
        const w = [points[i], points[i + 1], points[i + 2]], s = project(w);
        if (prev && s.front && prev.front) {
          let a = alpha;
          if (shadowAware) { const ax = w[0] * sun[0] + w[1] * sun[1] + w[2] * sun[2]; if (ax < 0 && Math.hypot(w[0] - ax * sun[0], w[1] - ax * sun[1], w[2] - ax * sun[2]) < 1) a *= 0.4; }
          g.globalAlpha = a; g.beginPath(); g.moveTo(prev.x, prev.y); g.lineTo(s.x, s.y); g.stroke();
        }
        prev = s;
      }
      g.globalAlpha = 1; g.setLineDash([]);
    }
    function dot(w, color, r, alpha = 1, ghost) { const s = project(w); if (!s.front && !(ghost && s.inView)) return; if (!s.front) alpha *= 0.38; g.globalAlpha = alpha; g.fillStyle = '#05070c'; g.beginPath(); g.arc(s.x, s.y, r + 1.5, 0, 6.2832); g.fill(); g.fillStyle = color; g.beginPath(); g.arc(s.x, s.y, r, 0, 6.2832); g.fill(); g.globalAlpha = 1; }

    const api = {
      kind: '2d',
      sync() {
        orbits = new Map();
        view.model.orbits.forEach((e, id) => { const def = O.define(e.spec); orbits.set(id, { id, def, opts: e.opts, color: col[e.opts.status] || col.imagined, dash: (STATUS[e.opts.status] || STATUS.imagined)[2], alpha: (STATUS[e.opts.status] || STATUS.imagined)[3], states: [] }); });
        earthKey = ''; view.invalidate();
      },
      setSize(w, h, pr) { W = w; H = h; PR = Math.min(2, root.devicePixelRatio || 1); cv.width = Math.round(w * PR); cv.height = Math.round(h * PR); cv.style.width = w + 'px'; cv.style.height = h + 'px'; earthKey = ''; },
      frame(t, params) {
        ms = t; P = params; gm = O.gmst(t);
        const s = O.sunEci(t); sun = O.toThree(O.eciToEcef([s.x, s.y, s.z], gm));
        orbits.forEach(ob => { ob.states = ob.def.slots.map((sl, k) => O.stateAt(ob.def, t, k)); });
        const contacts = [];
        view.model.stations.forEach(st => { orbits.forEach(ob => { const s0 = ob.states[0]; if (s0 && O.elevationDeg(s0.ecef, st.lat, st.lon) >= (st.minElDeg || 10) && !contacts.includes(st.id)) contacts.push(st.id); }); });
        view.contacts = contacts;
        return false;
      },
      applyCamera(rig) { const v = rig.view; cam = { p: rig.position(), sx: v.shiftX || 0, sy: v.shiftY || 0 }; cam.B = basis(); },
      render() {
        g.setTransform(PR, 0, 0, PR, 0, 0);
        g.fillStyle = night; g.fillRect(0, 0, W, H);
        // stars (inertial directions)
        g.fillStyle = '#E8ECF5';
        stars.forEach(st => { const w = eciW(st.v); const s = project([w[0] * 1e4 + cam.p[0], w[1] * 1e4 + cam.p[1], w[2] * 1e4 + cam.p[2]]); if (!s.front || s.x < 0 || s.y < 0 || s.x > W || s.y > H) return; g.globalAlpha = Math.min(1, 0.15 + 1.2 * Math.pow(10, -0.2 * (st.mag - 1))); g.fillRect(s.x, s.y, 1.2, 1.2); });
        g.globalAlpha = 1;
        if (view.model.earth.visible !== false) {
          drawEarth();
          if (view.model.earth.senegal !== false) { const pts = []; NS.earth && NS.earth.SENEGAL_RING ? NS.earth.SENEGAL_RING().forEach(([lo, la]) => pts.push(...O.llToThree(la, lo, 1.002))) : null; if (pts.length) poly(pts, text, 1.2, 'solid', 0.9); }
        }
        const focus = view.focusId();
        orbits.forEach((ob, id) => {
          const isF = id === focus, k = (view.emphasisK ? view.emphasisK(id, P) : (isF ? 1 : P.others)) * ob.alpha;
          for (let p = 0; p < Math.min(ob.def.planes, 24); p++) { const r = O.ring(ob.def, ms, p, 181), w = []; for (let i = 0; i < r.length; i += 3) w.push(...eciW([r[i], r[i + 1], r[i + 2]])); poly(w, ob.color, 1.5, ob.dash, 0.9 * k, true); }
          if (ob.opts.track !== false && ob.def.slots.length <= 3) {
            const per = O.periodS(ob.def, ms) * 1000, back = reduced() ? per * 3 : per * 0.5, fwd = reduced() ? per * 3 : per, pts = [];
            for (let t = ms - back; t <= ms + fwd; t += per / 120) { const s = O.stateAt(ob.def, t, 0); if (s) { const ll = O.ecefToLl(s.ecef); pts.push(...O.llToThree(ll.lat, ll.lon, 1.002)); } }
            poly(pts, ob.color, 1.2, ob.dash, 0.55 * k);
          }
          ob.states.forEach(s => { if (s) dot(O.toThree(s.ecef, 1 / O.RE), ob.color, ob.states.length > 1 ? 3 : 4.5, s.sunlit ? 1 : 0.5, true); });
          const fp = Math.max(isF ? P.footprint : 0, ob.opts.footprint ? 1 : 0), s0 = ob.states[0];
          if (fp > 0.01 && s0 && NS.swath) { const c = O.toThree(s0.ecef, 1 / O.RE), l = Math.hypot(...c); poly(NS.swath.circle(c.map(x => x / l), O.footprintAngle(s0.altKm, ob.opts.minElDeg || 10), 1.003), ob.color, 1.5, 'solid', fp); }
        });
        view.model.stations.forEach(st => {
          const w = O.llToThree(st.lat, st.lon, 1.002);
          orbits.forEach((ob, id) => { if (focus && id !== focus) return; const s0 = ob.states[0]; if (s0 && O.elevationDeg(s0.ecef, st.lat, st.lon) >= (st.minElDeg || 10)) poly([...w, ...O.toThree(s0.ecef, 1 / O.RE)], ob.color, 2, 'solid', 0.95); });
          dot(w, text, 3.5);
        });
        if (view.model.earth.dakar !== false && view.model.earth.senegal !== false && view.model.earth.visible !== false) dot(O.llToThree(14.6928, -17.4467, 1.002), text, 2.5);
        if (view.model.free && NS.free && NS.free.draw2d) NS.free.draw2d(view, view.model.free, { poly, dot, project });   // free paths and objects (free.js)
        void accent;
      },
      project,
      pickables() {
        const list = [];
        orbits.forEach((ob, id) => {
          ob.states.forEach((s, k) => { if (s) list.push({ kind: 'sat', id: ob.states.length > 1 ? id + ':' + k : id, orbit: id, world: O.toThree(s.ecef, 1 / O.RE), r: 14 }); });
          const r = O.ring(ob.def, ms, 0, 121), w = new Float32Array(r.length); for (let i = 0; i < r.length; i += 3) w.set(eciW([r[i], r[i + 1], r[i + 2]]), i);
          list.push({ kind: 'orbit', id, poly: w, r: 7 });
        });
        view.model.stations.forEach(st => list.push({ kind: 'station', id: st.id, world: O.llToThree(st.lat, st.lon, 1.002), r: 12 }));
        return list;
      },
      satWorld(id) { const [oid, k] = String(id).split(':'), ob = orbits.get(oid), s = ob && ob.states[+k || 0]; return s ? O.toThree(s.ecef, 1 / O.RE) : null; },
      dispose() { cv.remove(); day = nite = null; },
    };
    return api;
  }
  NS.fallback2d = { create };
})(window);
