/* SenSpaceLab v7 — scene3d/sat.js : generic parametric CubeSat (1U, 3U, 6U) built in code for three.js r158.
 * Lot A, agent A2. Plan docs/11_refonte_v7.md §9.1, §9.2 A12 ; contract docs/v7/contrats.md §8.1 (setSatellite).
 *
 * ALWAYS a generic model: the internal layout of GaindéSat-1A (or of any real satellite) is not public.
 * Envelope dimensions follow the CubeSat Design Specification (Cal Poly): 1U 100 x 100 x 113.5 mm, 3U 100 x 100 x 340.5 mm,
 * 6U 100 x 226.3 x 366 mm (6U CDS rev. 1.0). Masses and powers of the parts are GENERIC HYPOTHESES (mark H), never measurements.
 *
 * Classic script: window.GLSatModel. The pure part (layout, masses, explode offsets, sections) also loads in Node
 * (module.exports) for tests/unit/sat-model.test.js. The three.js part needs window.THREE (or a THREE passed in).
 *
 *   const sat = GLSatModel.create(THREE, { size: '1U'|'3U'|'6U', wings: 0..1, explode: 0..1, antennas: 0..1, quality: 'high'|'low', reduced })
 *   sat.group                      THREE.Group, 1 unit = 0.1 m (sat.unitMeters), long axis = +Y (antennas up, camera down)
 *   sat.setExplode(k, { instant }) spring 'object' (core/spring.js) ; sat.explode(k) is an alias
 *   sat.setWings(k), sat.setAntennas(k)
 *   sat.highlight(idOrSection|null)  hover: the others fade (120 ms)
 *   sat.focus(idOrSection|null)      the part slides out of the structure, the others fade ; -> { center, radius } (world)
 *   sat.pick(raycaster)            -> { kind: 'part', id, section } | null
 *   sat.anchor(id, v?)             world position of a part (hotspots, labels)
 *   sat.update(dtSeconds)          steps the springs ; -> true while something moves (render on demand)
 *   sat.dispose()                  frees geometries, materials and textures created here
 *   sat.parts, sat.sections, sat.layout
 *
 * GLSatModel.kit : shared helpers for ground.js and launcher.js (deterministic rng, canvas textures, rounded box,
 * studio/space environment for PBR reflections, spring tracks).
 */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GLSatModel = api;
})(typeof self !== 'undefined' ? self : this, function (root) {
  'use strict';

  /* ====================================================================== pure part (no DOM, no THREE) */

  const UNIT_M = 0.1; // 1 model unit = 100 mm
  const RAIL = 0.085; // 8.5 mm rails (CDS minimum width)
  const FOOT = 0.0675; // rail standoff beyond the end planes

  // CDS envelopes (mm). x = width, z = depth, y = rail length (long axis).
  const SIZES = Object.freeze({
    '1U': Object.freeze({ u: 1, x: 100, z: 100, y: 113.5, maxMassKg: 2, label: '1U, 10 × 10 × 11,35 cm' }),
    '3U': Object.freeze({ u: 3, x: 100, z: 100, y: 340.5, maxMassKg: 6, label: '3U, 10 × 10 × 34,05 cm' }),
    '6U': Object.freeze({ u: 6, x: 226.3, z: 100, y: 366, maxMassKg: 12, label: '6U, 22,63 × 10 × 36,6 cm' }),
  });

  const SECTIONS = Object.freeze([
    { num: 'I', id: 'structure', title: 'Structure', parts: ['frame'] },
    { num: 'II', id: 'energie', title: 'Énergie', parts: ['panels', 'wings', 'eps', 'battery'] },
    { num: 'III', id: 'bord', title: 'Ordinateur de bord', parts: ['obc', 'adcs'] },
    { num: 'IV', id: 'radio-antennes', title: 'Radio et antennes', parts: ['radio', 'antennas'] },
    { num: 'V', id: 'charge-utile', title: 'Charge utile', parts: ['camera'] },
  ].map(s => Object.freeze(s)));

  const PART_TEXT = Object.freeze({
    frame: ['Structure et rails', 'Le squelette en aluminium. Les quatre rails glissent dans le déployeur qui éjecte le CubeSat en orbite.'],
    panels: ['Panneaux solaires', 'Des cellules solaires à triple jonction collées sur les faces. Au soleil, elles alimentent le satellite et rechargent la batterie.'],
    wings: ['Ailes déployables', 'Des panneaux repliés contre le corps au lancement, ouverts en orbite par des charnières à ressort.'],
    eps: ['Carte d’énergie', 'Elle répartit le courant des panneaux entre la batterie et les autres cartes, et coupe ce qui consomme trop.'],
    battery: ['Batterie', 'Des accumulateurs lithium-ion qui prennent le relais quand le satellite passe dans l’ombre de la Terre.'],
    obc: ['Ordinateur de bord', 'Il lit les capteurs, range les données et décide quand émettre.'],
    adcs: ['Contrôle d’attitude', 'Des magnétocoupleurs, et des roues à réaction sur les grands formats, orientent le satellite.'],
    radio: ['Radio', 'Elle envoie les mesures vers la station au sol et reçoit ses ordres.'],
    antennas: ['Antennes ruban', 'Des lames de métal enroulées au lancement, qui se déplient une fois en orbite.'],
    camera: ['Caméra', 'Un objectif et un capteur d’image tournés vers la Terre.'],
  });

  // Generic orders of magnitude (grams, watts while active). Hypotheses written by SenSpaceLab, never measured values.
  const MASS_G = Object.freeze({
    '1U': { frame: 100, panels: 160, wings: 0, eps: 80, battery: 110, obc: 60, adcs: 70, radio: 85, antennas: 90, camera: 110 },
    '3U': { frame: 290, panels: 330, wings: 340, eps: 90, battery: 300, obc: 60, adcs: 650, radio: 90, antennas: 100, camera: 900 },
    '6U': { frame: 900, panels: 520, wings: 700, eps: 150, battery: 600, obc: 70, adcs: 900, radio: 100, antennas: 100, camera: 3500 },
  });
  const POWER_W = Object.freeze({
    '1U': { eps: 0.15, obc: 0.4, adcs: 0.3, radio: 3, camera: 1 },
    '3U': { eps: 0.2, obc: 0.4, adcs: 1.2, radio: 4, camera: 3 },
    '6U': { eps: 0.3, obc: 0.5, adcs: 2, radio: 5, camera: 6 },
  });

  const sizeOf = s => (SIZES[s] ? s : '1U');
  const clamp01 = k => Math.max(0, Math.min(1, Number(k) || 0));

  /** Envelope in model units (0.1 m) and in mm. */
  function dims(size) {
    const s = SIZES[sizeOf(size)];
    return { size: sizeOf(size), u: s.u, mm: { x: s.x, y: s.y, z: s.z }, x: s.x / 100, y: s.y / 100, z: s.z / 100, endY: s.y / 200 - FOOT, rail: RAIL, foot: FOOT, maxMassKg: s.maxMassKg, label: s.label };
  }

  /** Does this format carry deployable wings by default? (1U: no ; 3U, 6U: yes) */
  function hasWings(size) { return sizeOf(size) !== '1U'; }

  /** Internal layout: boards and modules along the long axis, in model units. Pure and tested. */
  function layout(size) {
    const d = dims(size), e = d.endY;
    const L = { dims: d, wings: hasWings(size), columns: [], boards: [], top: e - 0.035, bottom: -e + 0.02 };
    if (d.size === '1U') {
      L.columns = [{ x: 0, w: 0.9 }];
      L.boards = [
        { id: 'camera', kind: 'camera', x: 0, y: -0.29 },
        { id: 'battery', kind: 'battery', x: 0, y: -0.15 },
        { id: 'eps', kind: 'eps', x: 0, y: -0.01 },
        { id: 'obc', kind: 'obc', x: 0, y: 0.12 },
        { id: 'adcs', kind: 'adcs', x: 0, y: 0.25 },
        { id: 'radio', kind: 'radio', x: 0, y: 0.38 },
      ];
      L.lens = { x: 0, y0: -e + 0.005, y1: -0.3, r: 0.17 };
    } else if (d.size === '3U') {
      L.columns = [{ x: 0, w: 0.9 }];
      L.boards = [
        { id: 'camera', kind: 'camera', x: 0, y: -0.62 },
        { id: 'adcs', kind: 'wheels', x: 0, y: -0.38 },
        { id: 'battery', kind: 'battery', x: 0, y: -0.02 },
        { id: 'eps', kind: 'eps', x: 0, y: 0.28 },
        { id: 'obc', kind: 'obc', x: 0, y: 0.58 },
        { id: 'radio', kind: 'radio', x: 0, y: 0.9 },
      ];
      L.lens = { x: 0, y0: -e + 0.005, y1: -0.63, r: 0.3 };
    } else {
      const cx = d.x / 4 + 0.006; // two 3U-wide columns
      L.columns = [{ x: -cx, w: 0.9 }, { x: cx, w: 0.9 }];
      L.boards = [
        { id: 'camera', kind: 'camera', x: -cx, y: 0.32 },
        { id: 'adcs', kind: 'wheels', x: cx, y: -1.05 },
        { id: 'battery', kind: 'battery', x: cx, y: -0.62 },
        { id: 'eps', kind: 'eps', x: cx, y: -0.2 },
        { id: 'obc', kind: 'obc', x: cx, y: 0.2 },
        { id: 'radio', kind: 'radio', x: cx, y: 0.6 },
      ];
      L.lens = { x: -cx, y0: -e + 0.005, y1: 0.3, r: 0.38 };
    }
    return L;
  }

  /** Parts of a format with their generic data. */
  function parts(size) {
    const s = sizeOf(size), m = MASS_G[s], p = POWER_W[s];
    return Object.keys(PART_TEXT).filter(id => id !== 'wings' || hasWings(s)).map(id => {
      const sec = SECTIONS.find(x => x.parts.includes(id));
      return { id, section: sec.id, sectionNum: sec.num, name: PART_TEXT[id][0], desc: PART_TEXT[id][1], massG: m[id], powerW: p[id] ?? null, mark: 'H' };
    });
  }

  /** Total generic mass (kg) and the CDS limit. */
  function massBudget(size) {
    const s = sizeOf(size), total = parts(s).reduce((a, p) => a + p.massG, 0) / 1000;
    return { totalKg: Math.round(total * 1000) / 1000, maxKg: SIZES[s].maxMassKg, margin: Math.round((SIZES[s].maxMassKg - total) * 1000) / 1000 };
  }

  /** Spread factor of the stack in the exploded view (bigger formats spread less, so they still fit a frame). */
  function spreadOf(size) { return { '1U': 1.9, '3U': 0.75, '6U': 0.55 }[sizeOf(size)]; }

  /**
   * Explode offset [x, y, z] (model units) of a part or a board at progress k (0..1).
   * what: { id, y?, normal?: [x, y, z] } ; panels and wings move along their normal, modules along the long axis.
   */
  function explodeOffset(size, what, k) {
    const d = dims(size), sp = spreadOf(size), e = d.endY;
    k = Math.max(-0.3, Math.min(1.3, Number(k) || 0)); // the spring may overshoot a little
    const id = what.id;
    if (id === 'frame') return [0, 0, 0];
    if (id === 'panels' || id === 'wings') {
      const n = what.normal || [0, 0, 1], dist = 0.75 + 0.12 * Math.sqrt(d.u);
      return [n[0] * dist * k, n[1] * dist * k, n[2] * dist * k];
    }
    if (id === 'antennas') return [0, (e * sp + 0.55) * k, 0];
    const y = what.y || 0;
    if (id === 'camera') return [0, (Math.min(y, 0) * sp - 0.45) * k, 0];
    return [0, y * sp * k, 0];
  }

  /** Wing hinge angle (radians) for a deployment ratio (0 = stowed against the body, 1 = 90°, perpendicular). */
  function wingAngle(k) { return (Math.max(-0.2, Math.min(1.25, Number(k) || 0))) * Math.PI / 2; }

  /** Section id of a part, or the section itself. */
  function sectionOf(id) { const s = SECTIONS.find(x => x.id === id || x.parts.includes(id)); return s ? s.id : null; }
  /** Part ids designated by a part id or a section id. */
  function idsOf(id, size) {
    const have = parts(size).map(p => p.id);
    const s = SECTIONS.find(x => x.id === id || x.num === id);
    return (s ? s.parts : [id]).filter(x => have.includes(x));
  }

  /** Deterministic generator (mulberry32). Never Math.random (contract §10). */
  function rng(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /** Spring track on GLSpring ('object' preset by default); pure, usable in Node. */
  function track(x0, preset) {
    const S = (root && root.GLSpring) || (typeof require === 'function' ? safeRequire('../../core/spring.js') : null);
    const st = { x: x0, v: 0, target: x0, preset: preset || 'object' };
    return {
      get x() { return st.x; },
      get target() { return st.target; },
      set(t, instant) { st.target = t; if (instant) { st.x = t; st.v = 0; } },
      peek(x) { st.x = x; }, // temporary position (measuring a future state), velocity kept
      step(dt) {
        if (st.x === st.target && st.v === 0) return false;
        let left = Math.min(dt, 0.1);
        while (left > 1e-6) {
          const h = Math.min(left, 1 / 240);
          if (S) { const n = S.step(st, st.target, st.preset, h); st.x = n.x; st.v = n.v; }
          else { st.x += (st.target - st.x) * Math.min(1, h * 12); }
          left -= h;
        }
        if (Math.abs(st.x - st.target) < 1e-4 && Math.abs(st.v) < 1e-3) { st.x = st.target; st.v = 0; return false; }
        return true;
      },
    };
  }
  function safeRequire(p) { try { return require(p); } catch (e) { return null; } }

  /* ====================================================================== kit (three.js helpers) */

  const kit = (function () {
    const hasDoc = typeof document !== 'undefined';
    function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
    function texture(THREE, cv, o) {
      o = o || {};
      const t = new THREE.CanvasTexture(cv);
      if (o.srgb) t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = o.anisotropy || 8;
      if (o.repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(o.repeat[0], o.repeat[1]); }
      t.needsUpdate = true;
      return t;
    }
    /** Rounded box (port of the three.js example RoundedBoxGeometry, normals rounded on the edges only). */
    function roundedBox(THREE, w, h, d, r, seg) {
      seg = (seg || 2) * 2 + 1;
      r = Math.min(w / 2, h / 2, d / 2, r);
      const g0 = new THREE.BoxGeometry(1, 1, 1, seg, seg, seg), g = g0.toNonIndexed(); g0.dispose();
      const pos = g.attributes.position.array, nor = g.attributes.normal.array;
      const bx = w / 2 - r, by = h / 2 - r, bz = d / 2 - r, half = 0.5 / seg;
      for (let i = 0; i < pos.length; i += 3) {
        const px = pos[i], py = pos[i + 1], pz = pos[i + 2];
        let nx = px - Math.sign(px) * half, ny = py - Math.sign(py) * half, nz = pz - Math.sign(pz) * half;
        const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
        pos[i] = bx * Math.sign(px) + nx * r; pos[i + 1] = by * Math.sign(py) + ny * r; pos[i + 2] = bz * Math.sign(pz) + nz * r;
        nor[i] = nx; nor[i + 1] = ny; nor[i + 2] = nz;
      }
      g.attributes.position.needsUpdate = true;
      g.computeBoundingSphere();
      return g;
    }
    /** Fine noise canvas (deterministic), used for brushed metal, paint and concrete. */
    function noiseCanvas(w, h, seed, opts) {
      const o = Object.assign({ base: 128, amp: 40, streak: 0, blobs: 0 }, opts || {});
      const cv = canvas(w, h), c = cv.getContext('2d'), R = rng(seed), img = c.createImageData(w, h), D = img.data;
      // streaks: a 1D random profile stretched along x (brushed metal)
      const prof = new Float32Array(h); for (let y = 0; y < h; y++) prof[y] = R() - 0.5;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        const v = o.base + (R() - 0.5) * o.amp + prof[y] * o.streak;
        D[i] = D[i + 1] = D[i + 2] = Math.max(0, Math.min(255, v)); D[i + 3] = 255;
      }
      c.putImageData(img, 0, 0);
      for (let i = 0; i < o.blobs; i++) {
        const x = R() * w, y = R() * h, r = 4 + R() * w * 0.08, g = c.createRadialGradient(x, y, 0, x, y, r);
        const a = 0.05 + R() * 0.08, l = R() < 0.5 ? 0 : 255;
        g.addColorStop(0, `rgba(${l},${l},${l},${a})`); g.addColorStop(1, `rgba(${l},${l},${l},0)`);
        c.fillStyle = g; c.fillRect(x - r, y - r, 2 * r, 2 * r);
      }
      return cv;
    }

    /**
     * Pre-filtered environment for PBR reflections, built from a small emissive scene (no image file).
     * mood 'studio': soft boxes, for close-ups of objects ; 'space': black sky, Sun and the blue Earth below ; 'dusk': ground stations.
     */
    function environment(THREE, renderer, mood) {
      const s = new THREE.Scene();
      const mats = [], geos = [];
      const mk = (geo, col, pos, look) => {
        const m = new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide }); mats.push(m); geos.push(geo);
        const o = new THREE.Mesh(geo, m); o.position.set(pos[0], pos[1], pos[2]); if (look) o.lookAt(0, 0, 0); s.add(o); return o;
      };
      const C = (r, g, b, k) => new THREE.Color(r * k, g * k, b * k);
      const sky = mood === 'dusk' ? C(0.11, 0.14, 0.24, 1) : mood === 'studio' ? C(0.05, 0.056, 0.07, 1) : C(0.006, 0.008, 0.014, 1);
      mk(new THREE.SphereGeometry(60, 32, 16), sky, [0, 0, 0]);
      // the Earth (or the ground) below: a broad, dim, blue-ish bounce
      if (mood === 'dusk') mk(new THREE.CircleGeometry(55, 48), C(0.16, 0.14, 0.12, 1), [0, -20, 0], true);
      else mk(new THREE.CircleGeometry(48, 48), C(0.05, 0.11, 0.22, mood === 'studio' ? 1.4 : 1.8), [0, -24, 0], true);
      // the Sun (key) : small and very bright, gives the specular glints
      mk(new THREE.SphereGeometry(mood === 'dusk' ? 3.4 : 2.2, 16, 8), C(1, 0.96, 0.9, mood === 'dusk' ? 26 : 60), [26, 22, 18]);
      // soft boxes: long strips that draw readable edges on metal
      const strip = (w, h, k, p) => mk(new THREE.PlaneGeometry(w, h), C(0.92, 0.95, 1, k), p, true);
      if (mood === 'studio') {
        strip(40, 9, 3.2, [0, 34, 0]);
        strip(9, 30, 1.25, [-36, 6, 10]);
        strip(9, 30, 0.9, [30, 4, -26]);
        strip(30, 5, 0.6, [0, 6, -40]);
      } else if (mood === 'dusk') {
        strip(70, 18, 0.55, [0, 8, -45]); // bright horizon band
        strip(30, 10, 0.35, [-40, 14, 20]);
      } else {
        strip(12, 26, 0.35, [-36, 8, 10]);
        strip(30, 5, 0.25, [0, 30, -20]);
      }
      const pm = new THREE.PMREMGenerator(renderer);
      const rt = pm.fromScene(s, 0.035, 0.1, 200);
      pm.dispose(); mats.forEach(m => m.dispose()); geos.forEach(g => g.dispose());
      return rt; // rt.texture -> scene.environment ; rt.dispose() when done
    }

    /** Collects what a model creates, so dispose() frees everything (renderer.info.memory back to 0). */
    function bin() {
      const set = new Set();
      return {
        add(x) { if (x) set.add(x); return x; },
        dispose() { set.forEach(x => { if (x && x.dispose) x.dispose(); }); set.clear(); },
        get size() { return set.size; },
      };
    }
    return { hasDoc, canvas, texture, roundedBox, noiseCanvas, environment, bin, rng, track };
  })();

  /* ====================================================================== textures of the CubeSat */

  // Solar panel: PCB with triple-junction cells (80 x 40 mm, cropped corners), silver fingers and busbars, gold pads.
  // Three canvases drawn with the same shapes: albedo, ORM (R = cover glass mask -> clearcoat and iridescence,
  // G = roughness, B = metalness) and bump.
  function solarCanvases(pw, ph, P, seed, opts) {
    const o = Object.assign({ hole: null, back: false }, opts || {});
    const W = Math.max(8, Math.round(pw * P)), H = Math.max(8, Math.round(ph * P));
    const out = { albedo: kit.canvas(W, H), orm: kit.canvas(W, H), bump: kit.canvas(W, H) };
    const ctx = { albedo: out.albedo.getContext('2d'), orm: out.orm.getContext('2d'), bump: out.bump.getContext('2d') };
    const COL = {
      pcb: ['#121419', 'rgb(0,150,0)', 'rgb(40,40,40)'],
      trace: ['#181b21', 'rgb(0,120,0)', 'rgb(64,64,64)'],
      pad: ['#c8a04a', 'rgb(0,70,255)', 'rgb(90,90,90)'],
      silk: ['#cfd0c8', 'rgb(0,200,0)', 'rgb(70,70,70)'],
      cell: ['#222a6a', 'rgb(255,26,0)', 'rgb(58,58,58)'],
      finger: ['#9aa1ad', 'rgb(255,80,230)', 'rgb(100,100,100)'],
      bus: ['#c9ced6', 'rgb(255,60,255)', 'rgb(120,120,120)'],
      tab: ['#d4d8de', 'rgb(0,60,255)', 'rgb(130,130,130)'],
      glassEdge: ['rgba(190,205,235,0.25)', 'rgb(255,20,0)', 'rgb(66,66,66)'],
      back: ['#1c2027', 'rgb(0,160,0)', 'rgb(40,40,40)'],
    };
    const MODES = ['albedo', 'orm', 'bump'];
    const fill = (k, f) => MODES.forEach((m, i) => { ctx[m].fillStyle = COL[k][i]; f(ctx[m], m); });
    const R = rng(seed);
    const mm = v => v * P / 100; // 1 mm -> px (P = px per model unit = px per 100 mm)

    fill(o.back ? 'back' : 'pcb', c => c.fillRect(0, 0, W, H));
    // faint copper traces under the mask
    for (let i = 0; i < (o.back ? 60 : 18); i++) {
      const x = R() * W, y = R() * H, len = (0.2 + R()) * W * 0.4, vertical = R() < 0.5;
      fill('trace', c => c.fillRect(x, y, vertical ? mm(0.6) : len, vertical ? len : mm(0.6)));
    }
    if (o.back) {
      // back of a wing: mask, traces, a few pads and the hinge footprint
      for (let i = 0; i < 26; i++) { const x = R() * W, y = R() * H; fill('pad', c => c.fillRect(x, y, mm(2), mm(1.2))); }
      fill('silk', c => { c.globalAlpha = 1; c.lineWidth = Math.max(1, mm(0.25)); c.strokeStyle = c.fillStyle; c.strokeRect(mm(3), mm(3), W - mm(6), H - mm(6)); });
      return out;
    }
    // cell grid: 80 x 40 mm cells, long side horizontal (or vertical on wide faces when it fits more cells)
    const gap = 2.2, mx = 1.4, my = 4.5;
    const avW = pw * 100 - 2 * mx, avH = ph * 100 - 2 * my;
    const fits = (cw, ch) => Math.floor((avW + gap) / (cw + gap)) * Math.floor((avH + gap) / (ch + gap));
    const horiz = fits(80, 40) >= fits(40, 80);
    const cw = horiz ? 80 : 40, ch = horiz ? 40 : 80;
    const nx = Math.max(0, Math.floor((avW + gap) / (cw + gap))), ny = Math.max(0, Math.floor((avH + gap) / (ch + gap)));
    const gx = (pw * 100 - (nx * cw + (nx - 1) * gap)) / 2, gy = (ph * 100 - (ny * ch + (ny - 1) * gap)) / 2;
    const cells = [];
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const x = gx + i * (cw + gap), y = gy + j * (ch + gap);
      if (o.hole && Math.hypot(x + cw / 2 - o.hole[0] * 100, y + ch / 2 - o.hole[1] * 100) < o.hole[2] * 100 + 30) continue;
      cells.push([x, y]);
    }
    // silkscreen outlines and pads around cells
    cells.forEach(([x, y]) => {
      fill('silk', c => { c.lineWidth = Math.max(1, mm(0.2)); c.strokeStyle = c.fillStyle; c.strokeRect(mm(x - 0.9), mm(y - 0.9), mm(cw + 1.8), mm(ch + 1.8)); });
    });
    const cut = 4.2; // cropped corners (mm)
    cells.forEach(([x, y], n) => {
      const X = mm(x), Y = mm(y), Wc = mm(cw), Hc = mm(ch), C = mm(cut);
      const path = c => { c.beginPath(); c.moveTo(X + C, Y); c.lineTo(X + Wc, Y); c.lineTo(X + Wc, Y + Hc); c.lineTo(X + C, Y + Hc); c.lineTo(X, Y + Hc - C); c.lineTo(X, Y + C); c.closePath(); };
      fill('cell', c => { path(c); c.fill(); });
      // mottled crystal-like variation (albedo only)
      const a = ctx.albedo;
      a.save(); path(a); a.clip();
      for (let i = 0; i < 26; i++) {
        const bx = X + R() * Wc, by = Y + R() * Hc, br = mm(4 + R() * 16);
        const g = a.createRadialGradient(bx, by, 0, bx, by, br), pick = R();
        const col = pick < 0.45 ? '46,52,120' : pick < 0.8 ? '18,20,52' : '70,40,110';
        g.addColorStop(0, `rgba(${col},${0.10 + R() * 0.12})`); g.addColorStop(1, `rgba(${col},0)`);
        a.fillStyle = g; a.fillRect(bx - br, by - br, 2 * br, 2 * br);
      }
      a.restore();
      // grid fingers, perpendicular to the busbar (busbar along the long side)
      const along = horiz; // busbar horizontal at the top of the cell when horizontal
      const pitch = 1.15, fw = Math.max(0.6, mm(0.11));
      MODES.forEach((m, mi) => {
        const c = ctx[m]; c.save(); path(c); c.clip();
        c.globalAlpha = m === 'albedo' ? 0.55 : 1; c.fillStyle = COL.finger[mi];
        if (along) for (let t = x + 1.5; t < x + cw - 0.5; t += pitch) c.fillRect(mm(t), Y + mm(1.6), fw, Hc - mm(2.2));
        else for (let t = y + 1.5; t < y + ch - 0.5; t += pitch) c.fillRect(X + mm(1.6), mm(t), Wc - mm(2.2), fw);
        c.restore();
      });
      // busbar + interconnect tabs (welded, they cross to the next cell)
      fill('bus', c => { if (along) c.fillRect(X + C, Y + mm(0.2), Wc - C - mm(0.4), mm(1.3)); else c.fillRect(X + mm(0.2), Y + C, mm(1.3), Hc - C - mm(0.4)); });
      fill('tab', c => {
        for (let t = 0; t < 3; t++) {
          if (along) c.fillRect(X + Wc * (0.22 + t * 0.28), Y - mm(1.6), mm(3.2), mm(3.2));
          else c.fillRect(X - mm(1.6), Y + Hc * (0.22 + t * 0.28), mm(3.2), mm(3.2));
        }
      });
      fill('glassEdge', c => { c.lineWidth = Math.max(1, mm(0.3)); c.strokeStyle = c.fillStyle; path(c); c.stroke(); });
      if (n === 0) cells.first = [x, y];
    });
    // sun sensor and temperature sensor footprints near an edge
    const sx = (cells.length ? 4 : pw * 50 - 4), sy = my * 0.25;
    fill('pad', c => { c.fillRect(mm(sx), mm(sy), mm(5), mm(3.4)); c.fillRect(mm(sx + 7), mm(sy + 0.6), mm(2), mm(2)); });
    if (o.hole) {
      const [hx, hy, hr] = o.hole;
      fill('pad', c => { c.beginPath(); c.arc(mm(hx * 100), mm(hy * 100), mm(hr * 100 + 3), 0, Math.PI * 2); c.fill(); });
    }
    return out;
  }

  // Internal PCB: solder mask colour, traces with 45° bends, vias, pads under components, silkscreen, plated holes.
  function boardCanvas(size, P, seed, maskHex, comps, notch) {
    const W = Math.round(size * P), cv = kit.canvas(W, W), c = cv.getContext('2d'), R = rng(seed);
    const px = v => (v / size + 0.5) * W; // model coords (-size/2..size/2) -> px
    c.fillStyle = maskHex; c.fillRect(0, 0, W, W);
    // traces
    c.lineCap = 'round'; c.lineJoin = 'round';
    for (let i = 0; i < 70; i++) {
      c.strokeStyle = `rgba(255,255,255,${0.05 + R() * 0.05})`; c.lineWidth = 1 + R() * 2.2;
      let x = R() * W, y = R() * W; c.beginPath(); c.moveTo(x, y);
      for (let s = 0; s < 3; s++) {
        const L = (0.05 + R() * 0.25) * W, dir = Math.floor(R() * 8) * Math.PI / 4;
        x += Math.cos(dir) * L; y += Math.sin(dir) * L; c.lineTo(x, y);
      }
      c.stroke();
    }
    // vias
    c.fillStyle = 'rgba(214,180,100,0.85)';
    for (let i = 0; i < 160; i++) { c.beginPath(); c.arc(R() * W, R() * W, 1.1 + R() * 0.8, 0, 7); c.fill(); }
    // component pads and silkscreen
    comps.forEach(k => {
      const x0 = px(k.x - k.w / 2), x1 = px(k.x + k.w / 2), z0 = px(k.z - k.d / 2), z1 = px(k.z + k.d / 2);
      c.fillStyle = '#cfa451';
      if (k.legs) { // QFP pads
        const n = 10, sx = (x1 - x0) / n, sz = (z1 - z0) / n;
        for (let i = 0; i < n; i++) { c.fillRect(x0 + sx * (i + 0.25), z0 - 7, sx * 0.5, 6); c.fillRect(x0 + sx * (i + 0.25), z1 + 1, sx * 0.5, 6); c.fillRect(x0 - 7, z0 + sz * (i + 0.25), 6, sz * 0.5); c.fillRect(x1 + 1, z0 + sz * (i + 0.25), 6, sz * 0.5); }
      }
      c.strokeStyle = 'rgba(235,235,225,0.85)'; c.lineWidth = 1.3; c.strokeRect(x0 - 9, z0 - 9, x1 - x0 + 18, z1 - z0 + 18);
      c.fillStyle = 'rgba(235,235,225,0.85)'; c.beginPath(); c.arc(x0 - 13, z0 - 13, 2.2, 0, 7); c.fill();
    });
    // PC/104 header footprint (two rows of pads) along one edge
    c.fillStyle = '#cfa451';
    for (let i = 0; i < 26; i++) for (let r = 0; r < 2; r++) { c.beginPath(); c.arc(px(-0.33 + i * 0.026), px(-0.37 + r * 0.026), 3, 0, 7); c.fill(); }
    // plated mounting holes
    [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([a, b]) => {
      const x = px(a * (size / 2 - 0.06)), y = px(b * (size / 2 - 0.06));
      c.fillStyle = '#cfa451'; c.beginPath(); c.arc(x, y, W * 0.03, 0, 7); c.fill();
    });
    // board edge: a thin lighter rim
    c.strokeStyle = 'rgba(255,255,255,0.08)'; c.lineWidth = 3; c.strokeRect(1.5, 1.5, W - 3, W - 3);
    return cv;
  }

  /* ====================================================================== the CubeSat */

  function create(THREE, opts) {
    THREE = THREE || root.THREE;
    const o = Object.assign({ size: '1U', wings: 0, explode: 0, antennas: 1, quality: 'high', reduced: false, generic: true }, opts || {});
    o.size = sizeOf(o.size);
    const hi = o.quality !== 'low';
    const B = kit.bin();
    const L = layout(o.size), D = L.dims, e = D.endY;
    const P = hi ? 640 : 300; // px per model unit for the panel textures
    const group = new THREE.Group(); group.name = 'cubesat-' + o.size;
    group.userData.generic = true;
    const partDefs = parts(o.size);
    const partGroups = {}; // id -> THREE.Group (moves when exploded)
    const movers = []; // { obj, base: Vector3, what }
    const lines = []; // alignment lines of the exploded view

    /* ---------- materials (one set per part, so that fading one part never fades another) */
    const shared = {};
    const alNoise = B.add(kit.texture(THREE, kit.noiseCanvas(hi ? 256 : 128, hi ? 256 : 128, 11, { base: 120, amp: 26, streak: 60 }), { repeat: [2, 2] }));
    const darkNoise = B.add(kit.texture(THREE, kit.noiseCanvas(128, 128, 12, { base: 150, amp: 40, blobs: 20 }), { repeat: [3, 3] }));
    shared.alu = () => new THREE.MeshPhysicalMaterial({ color: 0xC4C9D0, metalness: 1, roughness: 0.32, roughnessMap: alNoise, anisotropy: hi ? 0.5 : 0 });
    shared.aluHard = () => new THREE.MeshPhysicalMaterial({ color: 0xA9AFB8, metalness: 1, roughness: 0.38, roughnessMap: alNoise }); // hard-anodised rails
    shared.black = () => new THREE.MeshStandardMaterial({ color: 0x17191E, metalness: 0.2, roughness: 0.55, roughnessMap: darkNoise });
    shared.anodBlack = () => new THREE.MeshPhysicalMaterial({ color: 0x0E0F12, metalness: 0.6, roughness: 0.36, roughnessMap: darkNoise, clearcoat: 0.2 });
    shared.gold = () => new THREE.MeshStandardMaterial({ color: 0xE0B45A, metalness: 1, roughness: 0.25 });
    shared.steel = () => new THREE.MeshStandardMaterial({ color: 0xBFC4CA, metalness: 1, roughness: 0.28 });
    shared.chip = () => new THREE.MeshStandardMaterial({ color: 0x1A1B1F, metalness: 0.05, roughness: 0.42 });
    shared.tin = () => new THREE.MeshStandardMaterial({ color: 0xC9CCD0, metalness: 1, roughness: 0.38, roughnessMap: alNoise });
    shared.copper = () => new THREE.MeshPhysicalMaterial({ color: 0xC0703C, metalness: 1, roughness: 0.3, clearcoat: 0.6, clearcoatRoughness: 0.2 });
    shared.kapton = () => new THREE.MeshPhysicalMaterial({ color: 0xC27A1E, metalness: 0, roughness: 0.25, transmission: 0, clearcoat: 1, clearcoatRoughness: 0.1, transparent: true, opacity: 0.88 });
    shared.fr4 = () => new THREE.MeshStandardMaterial({ color: 0x6B6A4A, roughness: 0.7 });
    shared.glass = () => new THREE.MeshPhysicalMaterial({ color: 0x0A0C12, metalness: 0, roughness: 0.04, clearcoat: 1, clearcoatRoughness: 0.02, iridescence: 1, iridescenceIOR: 1.6, iridescenceThicknessRange: [260, 520], envMapIntensity: 1.6 });
    shared.tape = () => new THREE.MeshPhysicalMaterial({ color: 0xC9C1A8, metalness: 0.95, roughness: 0.32, side: THREE.DoubleSide, clearcoat: 0.3 });
    shared.cellWrap = () => new THREE.MeshPhysicalMaterial({ color: 0x1E5C6A, metalness: 0.1, roughness: 0.38, clearcoat: 0.8, clearcoatRoughness: 0.18 });
    shared.white = () => new THREE.MeshStandardMaterial({ color: 0xE9E7E1, roughness: 0.6 });

    const matCache = {}; // part id -> { key -> material }
    function mat(part, key) {
      const k = matCache[part] || (matCache[part] = {});
      if (!k[key]) { k[key] = B.add(shared[key]()); }
      return k[key];
    }
    const geoCache = {};
    function geo(key, make) { return geoCache[key] || (geoCache[key] = B.add(make())); }
    function mesh(part, g, m, parent, pos, rot) {
      const x = new THREE.Mesh(g, typeof m === 'string' ? mat(part, m) : m);
      if (pos) x.position.set(pos[0], pos[1], pos[2]);
      if (rot) x.rotation.set(rot[0], rot[1], rot[2]);
      x.castShadow = true; x.receiveShadow = true;
      x.userData.part = part;
      (parent || partGroups[part]).add(x);
      return x;
    }
    function partGroup(id) {
      const g = new THREE.Group(); g.name = id; g.userData.part = id; group.add(g); partGroups[id] = g; return g;
    }
    function own(part, m) { // register a material created on the fly for one part
      const k = matCache[part] || (matCache[part] = {});
      k['own' + Object.keys(k).length] = B.add(m); return m;
    }

    /* ---------- I. frame: 4 rails with feet, rings at each end and at each U, screws */
    const frame = partGroup('frame');
    const W = D.x, Dz = D.z, railLen = D.y;
    const railGeo = geo('rail', () => kit.roundedBox(THREE, RAIL, railLen, RAIL, 0.012, hi ? 2 : 1));
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    const railX = W / 2 - RAIL / 2, railZ = Dz / 2 - RAIL / 2;
    corners.forEach(([a, b]) => mesh('frame', railGeo, 'aluHard', frame, [a * railX, 0, b * railZ]));
    // separation springs (plungers) on two top feet and the deployment switch on a bottom foot
    const plunger = geo('plunger', () => new THREE.CylinderGeometry(0.016, 0.016, 0.03, 16));
    mesh('frame', plunger, 'steel', frame, [-railX, railLen / 2 + 0.012, -railZ]);
    mesh('frame', plunger, 'steel', frame, [railX, railLen / 2 + 0.012, railZ]);
    mesh('frame', plunger, 'gold', frame, [railX, -railLen / 2 - 0.012, -railZ]);
    // rings: bars along X and Z on each face, at the end planes and at each U boundary
    const ringYs = [];
    const nU = D.size === '1U' ? 1 : 3;
    for (let i = 0; i <= nU; i++) ringYs.push(-e + 0.03 + i * (2 * e - 0.06) / nU);
    const barH = 0.06, barT = 0.025, inset = 0.028;
    const barX = geo('barX', () => kit.roundedBox(THREE, W - 2 * RAIL + 0.004, barH, barT, 0.006, 1));
    const barZ = geo('barZ', () => kit.roundedBox(THREE, barT, barH, Dz - 2 * RAIL + 0.004, 0.006, 1));
    ringYs.forEach(y => {
      [-1, 1].forEach(s => {
        mesh('frame', barX, 'alu', frame, [0, y, s * (Dz / 2 - inset - barT / 2)]);
        mesh('frame', barZ, 'alu', frame, [s * (W / 2 - inset - barT / 2), y, 0]);
      });
    });
    if (D.size === '6U') { // central posts on the big faces
      const post = geo('post', () => kit.roundedBox(THREE, 0.05, 2 * e, barT, 0.006, 1));
      [-1, 1].forEach(s => mesh('frame', post, 'alu', frame, [0, 0, s * (Dz / 2 - inset - barT / 2)]));
    }
    // bottom plate with the camera aperture and lightening pockets
    {
      const sh = new THREE.Shape();
      const hw = W / 2 - RAIL + 0.002, hd = Dz / 2 - RAIL + 0.002;
      sh.moveTo(-hw, -hd); sh.lineTo(hw, -hd); sh.lineTo(hw, hd); sh.lineTo(-hw, hd); sh.closePath();
      const ap = new THREE.Path(); ap.absarc(L.lens.x, 0, L.lens.r + 0.02, 0, Math.PI * 2, true); sh.holes.push(ap);
      // lightening pockets in the corners
      [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([a, b]) => {
        const p = new THREE.Path(), cx = a * (hw - 0.09), cz = b * (hd - 0.09);
        if (Math.hypot(cx - L.lens.x, cz) < L.lens.r + 0.1) return;
        p.absarc(cx, cz, 0.04, 0, Math.PI * 2, true); sh.holes.push(p);
      });
      const g = B.add(new THREE.ExtrudeGeometry(sh, { depth: 0.02, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.004, bevelSegments: 2, curveSegments: hi ? 48 : 20 }));
      const m = mesh('frame', g, 'alu', frame, [0, -e + 0.01, 0], [Math.PI / 2, 0, 0]);
      m.name = 'bottom-plate';
    }
    // screws (instanced) on the rings
    {
      const sg = geo('screw', () => new THREE.CylinderGeometry(0.011, 0.011, 0.007, 12));
      const pts = [];
      ringYs.forEach(y => [-1, 1].forEach(s => {
        [-0.32, 0.32].forEach(f => { pts.push([f * W, y, s * (Dz / 2 - 0.004), 'z']); pts.push([s * (W / 2 - 0.004), y, f * Dz, 'x']); });
      }));
      const im = new THREE.InstancedMesh(sg, mat('frame', 'steel'), pts.length);
      const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(1, 1, 1), v = new THREE.Vector3();
      pts.forEach((p, i) => {
        q.setFromEuler(new THREE.Euler(p[3] === 'z' ? Math.PI / 2 : 0, 0, p[3] === 'x' ? Math.PI / 2 : 0));
        m4.compose(v.set(p[0], p[1], p[2]), q, sc); im.setMatrixAt(i, m4);
      });
      im.castShadow = true; im.userData.part = 'frame'; frame.add(im);
    }

    /* ---------- II. body-mounted solar panels */
    const panels = partGroup('panels');
    const panelT = 0.016;
    const faces = [ // normal, along (width) axis, face size
      { n: [0, 0, 1], w: W - 2 * RAIL + 0.012, off: Dz / 2 - 0.012 },
      { n: [0, 0, -1], w: W - 2 * RAIL + 0.012, off: Dz / 2 - 0.012 },
      { n: [1, 0, 0], w: Dz - 2 * RAIL + 0.012, off: W / 2 - 0.012 },
      { n: [-1, 0, 0], w: Dz - 2 * RAIL + 0.012, off: W / 2 - 0.012 },
    ];
    const ph = 2 * e - 0.012;
    const panelTex = {};
    function solarMaterial(part, pw, phh, seed, back) {
      const key = `${pw.toFixed(3)}x${phh.toFixed(3)}${back ? 'b' : ''}`;
      let T = panelTex[key];
      if (!T) {
        const cvs = solarCanvases(pw, phh, back ? P * 0.5 : P, seed, { back });
        T = panelTex[key] = {
          map: B.add(kit.texture(THREE, cvs.albedo, { srgb: true })),
          orm: B.add(kit.texture(THREE, cvs.orm)),
          bump: B.add(kit.texture(THREE, cvs.bump)),
        };
      }
      return own(part, new THREE.MeshPhysicalMaterial({
        map: T.map, roughnessMap: T.orm, metalnessMap: T.orm, roughness: 1, metalness: 1,
        bumpMap: T.bump, bumpScale: hi ? 0.6 : 0.3,
        clearcoat: back ? 0.15 : 1, clearcoatMap: back ? null : T.orm, clearcoatRoughness: 0.06,
        iridescence: back ? 0 : 0.55, iridescenceMap: back ? null : T.orm, iridescenceIOR: 1.45, iridescenceThicknessRange: [180, 420],
        envMapIntensity: 1.15,
      }));
    }
    faces.forEach((f, i) => {
      const front = solarMaterial('panels', f.w, ph, 31 + i, false);
      const edge = mat('panels', 'fr4');
      const g = B.add(new THREE.BoxGeometry(f.w, ph, panelT));
      const m = new THREE.Mesh(g, [edge, edge, edge, edge, front, mat('panels', 'black')]);
      m.castShadow = m.receiveShadow = true; m.userData.part = 'panels';
      const holder = new THREE.Group();
      holder.add(m);
      holder.position.set(f.n[0] * (f.off - panelT / 2), 0, f.n[2] * (f.off - panelT / 2));
      holder.rotation.y = Math.atan2(f.n[0], f.n[2]);
      panels.add(holder);
      movers.push({ obj: holder, base: holder.position.clone(), what: { id: 'panels', normal: f.n } });
    });

    /* ---------- II. deployable wings (3U, 6U): hinged at the +Y end, cells facing +Y once deployed */
    const wingHinges = [], lensRef = { obj: null };
    if (L.wings) {
      const wings = partGroup('wings');
      const wFaces = D.size === '6U' ? faces.filter(f => f.n[2] !== 0) : faces;
      wFaces.forEach((f, i) => {
        const wW = f.w + (D.size === '6U' ? 0 : 0.0), wL = ph - 0.04;
        const outer = solarMaterial('wings', wW, wL, 71 + i, false);
        const inner = solarMaterial('wings', wW, wL, 91 + i, true);
        const edge = mat('wings', 'fr4');
        const g = B.add(new THREE.BoxGeometry(wW, wL, panelT));
        const m = new THREE.Mesh(g, [edge, edge, edge, edge, outer, inner]);
        m.castShadow = m.receiveShadow = true; m.userData.part = 'wings';
        m.position.set(0, -wL / 2, panelT / 2); // hangs from the hinge
        const hinge = new THREE.Group(); hinge.add(m);
        // spring hinges
        const hg = geo('hinge', () => new THREE.CylinderGeometry(0.014, 0.014, 0.09, 14));
        [-0.3, 0.3].forEach(s => { const h = mesh('wings', hg, 'steel', hinge, [s * wW, 0, 0.006], [0, 0, Math.PI / 2]); h.userData.part = 'wings'; });
        // the hinge line sits just outside the body panel, at the top ring
        const out = f.off + 0.006;
        const holder = new THREE.Group();
        holder.position.set(f.n[0] * out, e - 0.02, f.n[2] * out);
        holder.rotation.y = Math.atan2(f.n[0], f.n[2]);
        holder.add(hinge);
        wings.add(holder);
        wingHinges.push(hinge);
        movers.push({ obj: holder, base: holder.position.clone(), what: { id: 'wings', normal: f.n } });
      });
    }

    /* ---------- boards (PC/104-like, corner notches, mounting holes) */
    const boardSize = 0.9;
    function boardGeometry(size) {
      return geo('board' + size, () => {
        const h = size / 2, n = 0.055; // corner notch for the rails
        const s = new THREE.Shape();
        s.moveTo(-h + n, -h); s.lineTo(h - n, -h); s.lineTo(h - n, -h + n * 0.0); s.lineTo(h, -h + n); s.lineTo(h, h - n); s.lineTo(h - n, h); s.lineTo(-h + n, h); s.lineTo(-h, h - n); s.lineTo(-h, -h + n); s.closePath();
        [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([a, b]) => { const p = new THREE.Path(); p.absarc(a * (h - 0.06), b * (h - 0.06), 0.017, 0, Math.PI * 2, true); s.holes.push(p); });
        const g = new THREE.ExtrudeGeometry(s, { depth: 0.016, bevelEnabled: false, curveSegments: hi ? 16 : 8 });
        g.rotateX(-Math.PI / 2); // top face now +Y
        return g;
      });
    }
    const MASK = { eps: '#1E4A35', battery: '#16181C', obc: '#15372A', adcs: '#1B2F57', wheels: '#1B2F57', radio: '#1E4A35', camera: '#16181C' };
    // components per board kind (x, z in board coords, w, d, h) ; deterministic
    function compsOf(kind, seed) {
      const R = rng(seed), c = [];
      const add = (x, z, w, d, h, k) => c.push({ x, z, w, d, h, k: k || 'chip', legs: k === 'qfp' });
      if (kind === 'obc') { add(-0.08, 0.05, 0.16, 0.16, 0.018, 'qfp'); add(0.18, 0.1, 0.12, 0.07, 0.012); add(0.18, -0.06, 0.12, 0.07, 0.012); add(-0.2, -0.2, 0.06, 0.035, 0.012, 'xtal'); add(0.22, 0.27, 0.14, 0.1, 0.02, 'sd'); }
      if (kind === 'eps') { add(-0.2, 0.1, 0.11, 0.11, 0.05, 'ind'); add(-0.05, 0.1, 0.11, 0.11, 0.05, 'ind'); add(0.18, 0.12, 0.1, 0.1, 0.018, 'qfp'); add(0.1, -0.12, 0.07, 0.06, 0.014); add(-0.15, -0.12, 0.07, 0.06, 0.014); add(0.28, -0.2, 0.05, 0.03, 0.02, 'tant'); add(0.28, -0.1, 0.05, 0.03, 0.02, 'tant'); }
      if (kind === 'radio') { add(-0.1, 0.03, 0.4, 0.3, 0.045, 'can'); add(0.24, 0.12, 0.09, 0.09, 0.015, 'qfp'); add(0.26, -0.2, 0.05, 0.05, 0.05, 'sma'); }
      if (kind === 'camera') { add(0, 0.0, 0.2, 0.2, 0.01, 'sensor'); add(0.25, 0.22, 0.12, 0.12, 0.016, 'qfp'); add(-0.25, 0.22, 0.1, 0.06, 0.012); }
      if (kind === 'adcs' || kind === 'wheels') { add(0.24, 0.25, 0.1, 0.1, 0.016, 'qfp'); add(-0.25, 0.27, 0.07, 0.05, 0.012); }
      if (kind === 'battery') { add(0.27, 0.3, 0.08, 0.06, 0.014); }
      // passives scattered (avoid the big parts)
      for (let i = 0; i < (hi ? 46 : 18); i++) {
        const x = (R() - 0.5) * 0.74, z = (R() - 0.5) * 0.74;
        if (c.some(k => Math.abs(x - k.x) < k.w / 2 + 0.03 && Math.abs(z - k.z) < k.d / 2 + 0.03)) continue;
        c.push({ x, z, w: 0.024, d: 0.013, h: 0.01, k: R() < 0.55 ? 'cap' : 'res', rot: R() < 0.5 });
      }
      return c;
    }
    const pinGeo = geo('pin', () => new THREE.CylinderGeometry(0.0035, 0.0035, 0.07, 6));
    const allPins = [];

    function buildBoard(b, idx) {
      const id = b.id, pg = partGroups[id] || partGroup(id);
      const holder = new THREE.Group(); holder.position.set(b.x, b.y, 0); pg.add(holder);
      if (b.kind === 'camera') holder.rotation.x = Math.PI; // the image sensor faces the lens, below
      const comps = compsOf(b.kind, 101 + idx * 17);
      const tex = B.add(kit.texture(THREE, boardCanvas(boardSize, hi ? 560 : 260, 7 + idx * 13, MASK[b.kind] || '#1E4A35', comps.filter(k => k.k !== 'cap' && k.k !== 'res')), { srgb: true }));
      tex.repeat.set(1 / boardSize, -1 / boardSize); tex.offset.set(0.5, 0.5); tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
      const top = own(id, new THREE.MeshPhysicalMaterial({ map: tex, roughness: 0.5, metalness: 0.05, clearcoat: 0.5, clearcoatRoughness: 0.35 }));
      const edge = mat(id, 'fr4');
      const pcb = new THREE.Mesh(boardGeometry(boardSize), [top, edge]);
      pcb.castShadow = pcb.receiveShadow = true; pcb.userData.part = id; holder.add(pcb);
      // components
      const legGeo = geo('leg', () => new THREE.BoxGeometry(1, 1, 1));
      comps.forEach(k => {
        if (k.k === 'cap' || k.k === 'res') return;
        const y = 0.016;
        if (k.k === 'can') { // RF shield can
          const g = B.add(kit.roundedBox(THREE, k.w, k.h, k.d, 0.006, 1));
          mesh(id, g, 'tin', holder, [k.x, y + k.h / 2, k.z]);
          return;
        }
        if (k.k === 'ind') { const m = mesh(id, B.add(kit.roundedBox(THREE, k.w, k.h, k.d, 0.012, 1)), 'black', holder, [k.x, y + k.h / 2, k.z]); m.scale.set(1, 1, 1); return; }
        if (k.k === 'xtal') { mesh(id, B.add(kit.roundedBox(THREE, k.w, k.h, k.d, 0.008, 1)), 'tin', holder, [k.x, y + k.h / 2, k.z]); return; }
        if (k.k === 'sd') { mesh(id, B.add(new THREE.BoxGeometry(k.w, k.h, k.d)), 'tin', holder, [k.x, y + k.h / 2, k.z]); return; }
        if (k.k === 'tant') { const m = new THREE.MeshStandardMaterial({ color: 0xC98A1C, roughness: 0.45 }); own(id, m); mesh(id, B.add(new THREE.BoxGeometry(k.w, k.h, k.d)), m, holder, [k.x, y + k.h / 2, k.z]); return; }
        if (k.k === 'sma') { const g = geo('sma', () => new THREE.CylinderGeometry(0.018, 0.018, 0.06, 16)); mesh(id, g, 'gold', holder, [k.x, y + 0.03, k.z]); return; }
        if (k.k === 'sensor') { // image sensor: ceramic package with a glass lid
          mesh(id, B.add(new THREE.BoxGeometry(k.w, 0.012, k.d)), 'white', holder, [k.x, y + 0.006, k.z]);
          mesh(id, B.add(new THREE.BoxGeometry(k.w * 0.6, 0.004, k.d * 0.6)), 'glass', holder, [k.x, y + 0.014, k.z]);
          return;
        }
        const body = mesh(id, B.add(new THREE.BoxGeometry(k.w, k.h, k.d)), 'chip', holder, [k.x, y + k.h / 2 + (k.legs ? 0.002 : 0), k.z]);
        if (k.legs) { const lg = mesh(id, legGeo, 'tin', holder, [k.x, y + 0.002, k.z]); lg.scale.set(k.w + 0.03, 0.003, k.d + 0.03); }
        body.userData.part = id;
      });
      // passives: one InstancedMesh per board
      const pas = comps.filter(k => k.k === 'cap' || k.k === 'res');
      if (pas.length) {
        const im = new THREE.InstancedMesh(geo('passive', () => new THREE.BoxGeometry(1, 1, 1)), own(id, new THREE.MeshStandardMaterial({ roughness: 0.5, metalness: 0.1 })), pas.length);
        const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), col = new THREE.Color();
        pas.forEach((k, i) => {
          q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), k.rot ? Math.PI / 2 : 0);
          m4.compose(new THREE.Vector3(k.x, 0.016 + k.h / 2, k.z), q, new THREE.Vector3(k.w, k.h, k.d));
          im.setMatrixAt(i, m4); im.setColorAt(i, col.set(k.k === 'cap' ? 0xB89A6A : 0x222327));
        });
        im.castShadow = true; im.userData.part = id; holder.add(im);
      }
      // PC/104 connector: black block + gold pins through it
      const hdr = mesh(id, geo('hdr', () => new THREE.BoxGeometry(0.69, 0.06, 0.055)), 'black', holder, [0.0, 0.016 + 0.03, -0.357]);
      hdr.userData.part = id;
      for (let i = 0; i < 26; i++) for (let r = 0; r < 2; r++) allPins.push({ id, holder, p: [-0.33 + i * 0.026, 0.016 + 0.06, -0.37 + r * 0.026] });
      // board-specific hardware
      if (b.kind === 'battery') {
        const n = D.size === '1U' ? 2 : 4, cl = 0.65, r = 0.09;
        const cellG = geo('cell18650', () => new THREE.CylinderGeometry(r, r, cl, hi ? 40 : 18));
        const capG = geo('cellcap', () => new THREE.CylinderGeometry(r * 0.96, r * 0.96, 0.012, hi ? 40 : 18));
        for (let i = 0; i < n; i++) {
          const z = (i - (n - 1) / 2) * (n === 2 ? 0.24 : 0.19);
          mesh(id, cellG, 'cellWrap', holder, [0, 0.016 + r + 0.006, z], [0, 0, Math.PI / 2]);
          [-1, 1].forEach(s => mesh(id, capG, 'steel', holder, [s * (cl / 2 + 0.006), 0.016 + r + 0.006, z], [0, 0, Math.PI / 2]));
        }
        // aluminium brackets + kapton straps
        const br = geo('bracket', () => kit.roundedBox(THREE, 0.04, 0.2, (n === 2 ? 0.5 : 0.76), 0.008, 1));
        [-1, 1].forEach(s => mesh(id, br, 'alu', holder, [s * (cl / 2 + 0.035), 0.016 + 0.1, 0]));
        const strap = geo('strap' + n, () => new THREE.BoxGeometry(0.05, 0.004, n === 2 ? 0.46 : 0.72));
        [-0.14, 0.14].forEach(x => mesh(id, strap, 'kapton', holder, [x, 0.016 + 2 * r + 0.01, 0]));
      }
      if (b.kind === 'adcs') { // two ferrite-core magnetorquers and one air-core coil
        const rod = geo('mtq', () => new THREE.CylinderGeometry(0.035, 0.035, 0.55, hi ? 28 : 12));
        mesh(id, rod, 'copper', holder, [0, 0.016 + 0.045, -0.12], [0, 0, Math.PI / 2]);
        mesh(id, rod, 'copper', holder, [0.16, 0.016 + 0.045, 0.08], [Math.PI / 2, 0, 0]);
        const coil = geo('coil', () => new THREE.TorusGeometry(0.22, 0.02, hi ? 12 : 6, hi ? 48 : 20));
        const m = mesh(id, coil, 'copper', holder, [-0.15, 0.016 + 0.022, 0.1], [Math.PI / 2, 0, 0]); m.scale.set(0.55, 0.55, 0.55);
        const capRing = geo('mtqcap', () => new THREE.CylinderGeometry(0.04, 0.04, 0.02, 20));
        [-0.285, 0.285].forEach(x => mesh(id, capRing, 'black', holder, [x, 0.061, -0.12], [0, 0, Math.PI / 2]));
      }
      if (b.kind === 'wheels') { // three reaction wheels in housings + magnetorquer rods
        const hous = geo('wheelHousing', () => new THREE.CylinderGeometry(0.13, 0.13, 0.085, hi ? 40 : 16));
        const lid = geo('wheelLid', () => new THREE.CylinderGeometry(0.11, 0.11, 0.006, hi ? 40 : 16));
        [[-0.2, 0.17, 0], [0.2, 0.17, 0], [0, -0.17, 1]].forEach(([x, z, t], i) => {
          const g = new THREE.Group(); g.position.set(x, 0.016 + 0.06, z);
          if (t) g.rotation.z = Math.PI / 2, g.position.y = 0.016 + 0.14;
          holder.add(g);
          mesh(id, hous, 'anodBlack', g, [0, 0, 0]);
          mesh(id, lid, 'alu', g, [0, 0.045, 0]);
        });
        const rod = geo('mtq', () => new THREE.CylinderGeometry(0.035, 0.035, 0.55, hi ? 28 : 12));
        mesh(id, rod, 'copper', holder, [0, 0.016 + 0.04, 0.36], [0, 0, Math.PI / 2]);
      }
      // standoffs (spacers) under each board
      const so = geo('standoff', () => new THREE.CylinderGeometry(0.014, 0.014, 0.11, 6));
      [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([a, c]) => mesh(id, so, 'gold', holder, [a * (boardSize / 2 - 0.06), -0.055, c * (boardSize / 2 - 0.06)]));
      movers.push({ obj: pg, base: pg.position.clone(), what: { id: b.kind === 'camera' ? 'camera' : id, y: b.y } });
      return holder;
    }
    L.boards.forEach((b, i) => buildBoard(b, i));
    // pins of all PC/104 connectors, one InstancedMesh per board holder (they move with it)
    {
      const byHolder = new Map();
      allPins.forEach(p => { if (!byHolder.has(p.holder)) byHolder.set(p.holder, []); byHolder.get(p.holder).push(p); });
      byHolder.forEach((list, holder) => {
        const im = new THREE.InstancedMesh(pinGeo, mat(list[0].id, 'gold'), list.length);
        const m4 = new THREE.Matrix4();
        list.forEach((p, i) => { m4.makeTranslation(p.p[0], p.p[1], p.p[2]); im.setMatrixAt(i, m4); });
        im.userData.part = list[0].id; holder.add(im);
      });
    }

    /* ---------- V. camera lens (barrel through the bottom plate) */
    {
      const cam = partGroups.camera;
      const ln = L.lens, len = ln.y1 - ln.y0, r = ln.r;
      const lensHolder = new THREE.Group(); lensHolder.position.set(ln.x, 0, 0); cam.add(lensHolder); lensRef.obj = lensHolder;
      // the holder sits in the camera part group which moves with the camera board (y of the board)
      const camBoard = L.boards.find(b => b.id === 'camera');
      lensHolder.position.y = 0; void camBoard; // lens coordinates are absolute (the part group starts at 0)
      // barrel profile (lathe): stepped black anodised barrel with a knurled focus ring
      const pts = [];
      const add = (rr, y) => pts.push(new THREE.Vector2(rr, y));
      add(r * 0.42, ln.y0 - 0.012); add(r * 0.98, ln.y0 - 0.012); add(r, ln.y0 + 0.01); add(r, ln.y0 + len * 0.18);
      add(r * 0.9, ln.y0 + len * 0.2); add(r * 0.9, ln.y0 + len * 0.62); add(r * 0.97, ln.y0 + len * 0.64); add(r * 0.97, ln.y0 + len * 0.8);
      add(r * 0.8, ln.y0 + len * 0.82); add(r * 0.8, ln.y1); add(r * 0.45, ln.y1);
      const barrelG = B.add(new THREE.LatheGeometry(pts, hi ? 64 : 24));
      mesh('camera', barrelG, 'anodBlack', lensHolder);
      // knurled ring: thin tori
      const tor = geo('knurl' + r, () => new THREE.TorusGeometry(r * 0.97, 0.006, 6, hi ? 64 : 24));
      for (let i = 0; i < 6; i++) mesh('camera', tor, 'alu', lensHolder, [0, ln.y0 + len * (0.66 + i * 0.025), 0], [Math.PI / 2, 0, 0]);
      // front element: a shallow dome with AR coating (iridescent)
      const dome = B.add(new THREE.SphereGeometry(r * 1.6, hi ? 48 : 20, 12, 0, Math.PI * 2, 0, Math.asin(0.86 / 1.6)));
      const domeM = mesh('camera', dome, 'glass', lensHolder, [0, ln.y0 - 0.012 + r * 1.6 * Math.cos(Math.asin(0.86 / 1.6)) * 1, 0], [Math.PI, 0, 0]);
      domeM.castShadow = false;
      // inner aperture ring
      const ring = geo('ap' + r, () => new THREE.RingGeometry(r * 0.86, r * 0.98, hi ? 48 : 20));
      mesh('camera', ring, 'black', lensHolder, [0, ln.y0 - 0.0125, 0], [Math.PI / 2, 0, 0]);
    }

    /* ---------- IV. antenna deployment module on top + 4 tape antennas */
    const antHinges = [], coils = [];
    {
      const ant = partGroup('antennas');
      const hw = W - 2 * RAIL + 0.004, hd = Dz - 2 * RAIL + 0.004;
      const top = new THREE.Group(); top.position.y = L.top; ant.add(top);
      const plateTex = B.add(kit.texture(THREE, boardCanvas(hw, hi ? 520 : 260, 404, '#15171C', [{ x: 0, z: 0, w: 0.22, d: 0.12 }, { x: -0.22, z: 0.2, w: 0.1, d: 0.06 }, { x: 0.24, z: -0.2, w: 0.08, d: 0.08 }]), { srgb: true }));
      const plateTop = own('antennas', new THREE.MeshPhysicalMaterial({ map: plateTex, roughness: 0.5, metalness: 0.05, clearcoat: 0.5, clearcoatRoughness: 0.3 }));
      const plate = mesh('antennas', B.add(new THREE.BoxGeometry(hw, 0.035, hd)), [mat('antennas', 'fr4'), mat('antennas', 'fr4'), plateTop, mat('antennas', 'black'), mat('antennas', 'fr4'), mat('antennas', 'fr4')], top, [0, 0, 0]);
      mesh('antennas', B.add(new THREE.BoxGeometry(0.22, 0.03, 0.12)), 'black', top, [0, 0.032, 0]);
      mesh('antennas', B.add(new THREE.BoxGeometry(0.08, 0.012, 0.08)), 'chip', top, [0.24, 0.024, -0.2]);
      plate.name = 'antenna-plate';
      // white Delrin-like housings at the corners where the tapes come out, and burn resistors
      const hous = geo('antHousing', () => kit.roundedBox(THREE, 0.16, 0.03, 0.09, 0.008, 1));
      const tapeLen = D.size === '1U' ? 1.65 : 1.75;
      const tapeG = geo('tape', () => { const g = new THREE.CylinderGeometry(0.06, 0.06, 1, 8, 1, true, -0.4, 0.8); g.rotateZ(Math.PI / 2); g.translate(0.5, 0, 0); return g; });
      const coilG = geo('tapeCoil', () => new THREE.TorusGeometry(0.045, 0.012, 8, 20));
      [0, 1, 2, 3].forEach(i => {
        const ang = i * Math.PI / 2 + Math.PI / 4;
        const cx = Math.cos(ang) * (hw / 2 - 0.08) * Math.SQRT2 * 0.62, cz = Math.sin(ang) * (hd / 2 - 0.08) * Math.SQRT2 * 0.62;
        const hb = mesh('antennas', hous, 'alu', top, [cx, 0.03, cz]); hb.rotation.y = -(ang + Math.PI / 2);
        const coil = mesh('antennas', coilG, 'tape', top, [cx, 0.06, cz], [Math.PI / 2, 0, 0]); coils.push(coil);
        // each tape deploys along a tangent direction (turnstile)
        const hinge = new THREE.Group(); hinge.position.set(cx, 0.045, cz); hinge.rotation.y = -(ang + Math.PI / 2); top.add(hinge);
        const tape = mesh('antennas', tapeG, 'tape', hinge, [0, 0, 0]);
        tape.castShadow = true;
        tape.userData.len = tapeLen;
        antHinges.push(tape);
      });
      // coax from the radio to the module (a short curved cable)
      const radio = L.boards.find(b => b.id === 'radio');
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(radio.x + 0.26, radio.y + 0.07, -0.2), new THREE.Vector3(radio.x + 0.33, (radio.y + L.top) / 2, -0.3),
        new THREE.Vector3(radio.x + 0.3, L.top - 0.02, -0.32)]);
      const cab = B.add(new THREE.TubeGeometry(curve, 24, 0.009, 8, false));
      mesh('radio', cab, 'black', partGroups.radio, [0, 0, 0]);
      movers.push({ obj: ant, base: ant.position.clone(), what: { id: 'antennas' } });
    }

    /* ---------- exploded view: dashed alignment lines (thin, technical) */
    const lineMat = B.add(new THREE.LineDashedMaterial({ color: 0x8FA3C7, dashSize: 0.035, gapSize: 0.025, transparent: true, opacity: 0, depthWrite: false }));
    movers.forEach(mv => {
      const g = B.add(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]));
      const ln = new THREE.Line(g, lineMat); ln.frustumCulled = false; ln.renderOrder = 2; ln.userData.noPick = true;
      group.add(ln); lines.push({ ln, mv });
    });

    /* ---------- centres of parts at rest (hotspots, focus) */
    group.updateMatrixWorld(true);
    const restCenter = {};
    Object.keys(partGroups).forEach(id => {
      const bx = new THREE.Box3().setFromObject(partGroups[id]);
      restCenter[id] = bx.getCenter(new THREE.Vector3());
      group.worldToLocal(restCenter[id]);
    });

    /* ---------- state, springs, fades */
    const S = {
      explode: track(clamp01(o.explode)), wings: track(clamp01(o.wings)), antennas: track(clamp01(o.antennas)),
      pop: {}, fade: {}, highlight: null, focus: null,
    };
    Object.keys(partGroups).forEach(id => { S.pop[id] = track(0); S.fade[id] = track(1, 'ui'); });
    const reduced = () => !!o.reduced;

    function apply() {
      const k = S.explode.x;
      movers.forEach(mv => {
        const id = mv.what.id === 'camera' ? 'camera' : mv.what.id;
        const pid = mv.obj.userData.part || id;
        const kk = Math.max(k, (S.pop[pid] || S.pop[id] || { x: 0 }).x);
        const off = explodeOffset(o.size, mv.what, kk);
        mv.obj.position.set(mv.base.x + off[0], mv.base.y + off[1], mv.base.z + off[2]);
      });
      const wa = wingAngle(S.wings.x);
      if (lensRef.obj) lensRef.obj.position.y = -0.3 * Math.max(k, S.pop.camera ? S.pop.camera.x : 0);
      wingHinges.forEach(h => { h.rotation.x = -wa; });
      const ad = S.antennas.x;
      antHinges.forEach(t => { const l = Math.max(0.0001, 0.02 + ad * t.userData.len); t.scale.set(l, 1, 1); t.visible = ad > 0.01; }); coils.forEach(c => { c.visible = ad < 0.6; });
      // lines: from the rest position to the current position (only what moved)
      let any = 0;
      lines.forEach(({ ln, mv }) => {
        const a = mv.base, b = mv.obj.position, pa = ln.geometry.attributes.position;
        const d = a.distanceTo(b); any = Math.max(any, d);
        const c = restCenter[mv.obj.userData.part || mv.what.id] || restCenter[mv.what.id];
        const ax = c ? c.x + 0 : a.x, ay = c ? c.y : a.y, az = c ? c.z : a.z;
        const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
        pa.setXYZ(0, ax, ay, az); pa.setXYZ(1, ax + dx, ay + dy, az + dz); pa.needsUpdate = true;
        ln.computeLineDistances(); ln.visible = d > 0.02;
      });
      lineMat.opacity = Math.min(0.55, any * 1.2) * (S.focus ? 0.4 : 1);
      // fades
      Object.keys(partGroups).forEach(id => {
        const f = S.fade[id].x;
        const ms = matCache[id] ? Object.values(matCache[id]) : [];
        ms.forEach(m => {
          if (m.userData.baseOpacity === undefined) { m.userData.baseOpacity = m.opacity; m.userData.baseTransparent = m.transparent; }
          const op = m.userData.baseOpacity * f;
          const tr = f < 0.999 || m.userData.baseTransparent;
          if (m.transparent !== tr) { m.transparent = tr; m.needsUpdate = true; }
          m.opacity = op; m.depthWrite = f > 0.6;
        });
        partGroups[id].traverse(x => { if (x.isMesh) x.castShadow = f > 0.6; });
      });
    }
    function setExplode(k, opt) { S.explode.set(clamp01(k), (opt && opt.instant) || reduced()); if ((opt && opt.instant) || reduced()) apply(); return api; }
    function setWings(k, opt) { S.wings.set(L.wings ? clamp01(k) : 0, (opt && opt.instant) || reduced()); if ((opt && opt.instant) || reduced()) apply(); return api; }
    function setAntennas(k, opt) { S.antennas.set(clamp01(k), (opt && opt.instant) || reduced()); if ((opt && opt.instant) || reduced()) apply(); return api; }
    function setFades() {
      const sel = S.focus || S.highlight;
      const keep = sel ? idsOf(sel, o.size) : null;
      Object.keys(partGroups).forEach(id => S.fade[id].set(!keep || keep.includes(id) ? 1 : (S.focus ? 0.12 : 0.28), reduced()));
    }
    function highlight(id) { S.highlight = id || null; setFades(); if (reduced()) apply(); return api; }
    function focus(id) {
      S.focus = id || null;
      const ids = id ? idsOf(id, o.size) : [];
      Object.keys(partGroups).forEach(p => S.pop[p].set(ids.includes(p) && p !== 'frame' ? 0.75 : 0, reduced()));
      setFades();
      if (reduced()) apply();
      if (!id) return null;
      // where the part will be once out: use its exploded centre
      const box = new THREE.Box3();
      ids.forEach(p => { const c = restCenter[p]; if (!c) return; const off = explodeOffset(o.size, { id: p === 'camera' ? 'camera' : p, y: (L.boards.find(b => b.id === p) || {}).y, normal: [0, 0, 1] }, Math.max(0.75, S.explode.target)); box.expandByPoint(new THREE.Vector3(c.x + off[0], c.y + off[1], c.z + off[2])); });
      const center = box.getCenter(new THREE.Vector3()); group.localToWorld(center);
      return { center, radius: Math.max(0.6, box.getSize(new THREE.Vector3()).length() / 2 + 0.6) * group.scale.x };
    }
    function update(dt) {
      let moving = false;
      if (envFresh) { envFresh = false; moving = true; }
      moving = S.explode.step(dt) || moving;
      moving = S.wings.step(dt) || moving;
      moving = S.antennas.step(dt) || moving;
      Object.values(S.pop).forEach(t => { moving = t.step(dt) || moving; });
      Object.values(S.fade).forEach(t => { moving = t.step(dt) || moving; });
      apply();
      return moving;
    }
    function pick(raycaster) {
      const hits = raycaster.intersectObject(group, true);
      for (const h of hits) {
        let x = h.object; if (x.userData.noPick || !x.visible) continue;
        while (x && !x.userData.part) x = x.parent;
        if (!x) continue;
        const id = x.userData.part;
        if (S.fade[id] && S.fade[id].x < 0.5) continue; // faded parts are not picked
        return { kind: 'part', id, section: sectionOf(id), point: h.point };
      }
      return null;
    }
    /**
     * World point where a hotspot of the part goes. eye (world, optional): the camera position ; closed, the points of
     * the inner parts sit on the corner rail that faces the camera, then slide to the part as it comes out.
     */
    const _e = new THREE.Vector3();
    function anchor(id, v, eye) {
      v = v || new THREE.Vector3();
      const g = partGroups[id]; if (!g) return null;
      const c = restCenter[id];
      v.set(c.x + g.position.x, c.y + g.position.y, c.z + g.position.z);
      let sx = 1, sz = 1;
      if (eye) { group.worldToLocal(_e.copy(eye)); sx = Math.sign(_e.x) || 1; sz = Math.sign(_e.z) || 1; }
      if (id === 'panels' || id === 'wings') {
        const cand = movers.filter(x => x.what.id === id);
        const m = cand.reduce((best, x) => { const s = x.what.normal[0] * (eye ? _e.x : 0) + x.what.normal[2] * (eye ? _e.z : 1); return !best || s > best.s ? { x, s } : best; }, null).x;
        const n = m.what.normal, off = new THREE.Vector3().subVectors(m.obj.position, m.base);
        v.set(n[0] * D.x / 2, id === 'wings' ? e * 0.2 : -e * 0.35, n[2] * D.z / 2).add(off);
        if (id === 'wings') { const wa = wingAngle(S.wings.x), L2 = (2 * e - 0.05) / 2; v.set(n[0] * (D.x / 2 + Math.sin(wa) * L2), e - Math.cos(wa) * L2, n[2] * (D.z / 2 + Math.sin(wa) * L2)).add(off); }
      } else if (id === 'frame') {
        v.set(sx * (D.x / 2 - RAIL / 2), -D.y / 2 + 0.06, sz * (D.z / 2 - RAIL / 2));
      } else if (id !== 'antennas') {
        const open = Math.max(S.explode.x, S.pop[id] ? S.pop[id].x : 0), t = Math.min(1, Math.max(0, open / 0.4));
        const cx = sx * (D.x / 2 + 0.03), cz = sz * (D.z / 2 + 0.03);
        const bx = (L.boards.find(b => b.id === id) || { x: 0 }).x, ox = bx + sx * 0.47, oz = sz * 0.47;
        v.x = cx + (ox - cx) * t; v.z = cz + (oz - cz) * t;
      }
      return group.localToWorld(v);
    }
    /** World box of the visible model ; settled = true: as it will be once the springs have arrived. */
    function bounds(target, settled, bo) {
      const core = bo && bo.core;
      const b = target || new THREE.Box3(); b.makeEmpty();
      let saved = null;
      if (settled) {
        saved = [S.explode, S.wings, S.antennas].concat(Object.values(S.pop)).map(t => [t, t.x]);
        saved.forEach(([t]) => t.peek(t.target));
        apply();
      }
      group.updateMatrixWorld(true);
      const bb = new THREE.Box3();
      group.traverse(x => {
        if (!x.isMesh || x.isInstancedMesh || !x.visible || x.userData.noPick) return;
        if (core && x.userData.len) return; // tape antennas left out of the framing box
        if (!x.geometry.boundingBox) x.geometry.computeBoundingBox();
        b.union(bb.copy(x.geometry.boundingBox).applyMatrix4(x.matrixWorld));
      });
      if (saved) { saved.forEach(([t, x]) => t.peek(x)); apply(); group.updateMatrixWorld(true); }
      return b;
    }
    function shadowBox() { return bounds(null, true); }
    /* ---------- reflections: when the host scene has no environment (scene.environment), the model makes its own
       ('space' mood) on its first frame, so that metals and cells never render black. Built after the frame
       (never inside a render call), then update() asks for one more frame. Freed by dispose(). */
    let envRT = null, envState = o.envMap === false ? 2 : 0, envFresh = false, disposed = false;
    const probe = new THREE.Mesh(B.add(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0, 0, 0, 0, 0, 0], 3))), B.add(new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })));
    probe.frustumCulled = false; probe.userData.noPick = true;
    probe.onBeforeRender = (renderer, scene) => {
      if (envState) return;
      if (scene.environment) { envState = 2; return; }
      envState = 1;
      setTimeout(() => {
        if (disposed) return;
        envRT = B.add(kit.environment(THREE, renderer, o.envMood || 'space'));
        Object.values(matCache).forEach(k => Object.values(k).forEach(m => { if ('envMap' in m && !m.envMap) { m.envMap = envRT.texture; m.needsUpdate = true; } }));
        envState = 2; envFresh = true;
      }, 0);
    };
    group.add(probe);
    function dispose() { disposed = true; group.removeFromParent(); B.dispose(); }

    const api = {
      group, size: o.size, unitMeters: UNIT_M, dims: D, layout: L, generic: true,
      parts: partDefs, sections: SECTIONS.map(s => Object.assign({}, s, { parts: s.parts.filter(p => partDefs.some(x => x.id === p)) })),
      setExplode, explode: setExplode, setWings, setAntennas, highlight, focus, update, pick, anchor, bounds, shadowBox, dispose,
      view: o.size === '1U' ? { az: 0.68, el: 0.36, pad: 1.3 } : { az: 0.62, el: 0.3, pad: 0.92 },
      setReduced(v) { o.reduced = !!v; },
      get state() { return { explode: S.explode.target, wings: S.wings.target, antennas: S.antennas.target, focus: S.focus, highlight: S.highlight }; },
    };
    apply();
    return api;
  }

  return {
    UNIT_M, RAIL, FOOT, SIZES, SECTIONS, PART_TEXT, MASS_G, POWER_W,
    dims, hasWings, layout, parts, massBudget, spreadOf, explodeOffset, wingAngle, sectionOf, idsOf, rng, track,
    kit, create,
  };
});
