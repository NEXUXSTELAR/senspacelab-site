/* SenSpaceLab v7 — scene3d/orbit.js : orbits for GLScene (lot A, agent A1). docs/v7/contrats.md §8.1.
 *
 * Pure part (no DOM, no THREE; also loads in Node for tests/unit/scene-states.test.js):
 *   astro: jd(ms), gmst(ms) (IAU 1982, same as satellite.js gstime), sunEci(ms) (low-precision solar ephemeris,
 *          Astronomical Almanac, the formula already used by core/orbit_sgp4.js), subSolar(ms)
 *   circular orbits with the secular J2 drift of the node and of the argument of latitude,
 *   TLE orbits through SGP4 (window.satellite, vendor/satellite.min.js) on the closest TLE that is not in the future,
 *   Walker constellations (delta or star), beta angle, raanForBeta, eclipse test (cylindrical shadow), footprint.
 * Frames: ECI (TEME for SGP4) and ECEF in km ; the scene uses 1 unit = RE (6378.137 km) and three.js axes
 *   three = (x_ecef, z_ecef, -y_ecef)  -> north is +Y, longitude 0 is +X, longitude 90° E is -Z (same as SphereGeometry UVs).
 *
 * 3D part: build3d(ctx, id, def, opts) is called by core.js with window.THREE loaded.
 */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else { root.GLScene3D = root.GLScene3D || {}; root.GLScene3D.orbit = api; }
})(typeof self !== 'undefined' ? self : this, function (root) {
  'use strict';
  const D2R = Math.PI / 180, R2D = 180 / Math.PI, TAU = Math.PI * 2;
  const RE = 6378.137, MU = 398600.4418, J2 = 1.08262668e-3;
  const AU = 149597870.7;

  /* ------------------------------------------------------------------ astro */
  const jd = ms => ms / 86400000 + 2440587.5;
  function gmst(ms) {
    const T = (jd(ms) - 2451545.0) / 36525;
    let g = -6.2e-6 * T * T * T + 0.093104 * T * T + (876600 * 3600 + 8640184.812866) * T + 67310.54841; // seconds
    g = ((g * D2R / 240) % TAU + TAU) % TAU;
    return g;
  }
  /** Sun direction in ECI (unit vector) and distance (km). */
  function sunEci(ms) {
    const n = jd(ms) - 2451545.0;
    const L = 280.460 + 0.9856474 * n;
    const g = (357.528 + 0.9856003 * n) * D2R;
    const lam = (L + 1.915 * Math.sin(g) + 0.020 * Math.sin(2 * g)) * D2R;
    const eps = (23.439 - 0.0000004 * n) * D2R;
    const R = (1.00014 - 0.01671 * Math.cos(g) - 0.00014 * Math.cos(2 * g)) * AU;
    return { x: Math.cos(lam), y: Math.cos(eps) * Math.sin(lam), z: Math.sin(eps) * Math.sin(lam), km: R };
  }
  const eciToEcef = (v, g) => [v[0] * Math.cos(g) + v[1] * Math.sin(g), -v[0] * Math.sin(g) + v[1] * Math.cos(g), v[2]];
  function subSolar(ms) {
    const s = sunEci(ms), e = eciToEcef([s.x, s.y, s.z], gmst(ms));
    return { lat: Math.asin(e[2]) * R2D, lon: Math.atan2(e[1], e[0]) * R2D };
  }
  /** ECEF km (or unit) vector -> three.js axes, scaled. */
  const toThree = (v, k = 1) => [v[0] * k, v[2] * k, -v[1] * k];
  const llToEcef = (lat, lon, r = 1) => [r * Math.cos(lat * D2R) * Math.cos(lon * D2R), r * Math.cos(lat * D2R) * Math.sin(lon * D2R), r * Math.sin(lat * D2R)];
  const llToThree = (lat, lon, r = 1) => toThree(llToEcef(lat, lon, r));
  const ecefToLl = v => { const r = Math.hypot(v[0], v[1], v[2]); return { lat: Math.asin(v[2] / r) * R2D, lon: Math.atan2(v[1], v[0]) * R2D, r }; };

  /* ------------------------------------------------------------------ circular J2 */
  const EPOCH0 = Date.UTC(2025, 0, 1);
  function sunRa(ms) { const s = sunEci(ms); return Math.atan2(s.y, s.x); }
  /** Normalised circular orbit definition. */
  function circularDef(o) {
    const hKm = Number(o.hKm) || 500, incDeg = o.incDeg == null ? 97.4 : Number(o.incDeg);
    const epoch = o.epoch != null ? +new Date(o.epoch) : EPOCH0;
    let raanDeg = Number(o.raanDeg) || 0;
    if (o.ltanH != null) raanDeg = (sunRa(epoch) * R2D + (Number(o.ltanH) - 12) * 15 + 720) % 360;
    const a = RE + hKm, n = Math.sqrt(MU / (a * a * a)), k = J2 * (RE / a) ** 2, ci = Math.cos(incDeg * D2R);
    return {
      kind: 'circular', hKm, incDeg, raanDeg, epoch, a, n, u0Deg: Number(o.u0Deg) || 0,
      raanDot: -1.5 * n * k * ci, uDot: n * (1 + 1.5 * k * (4 * ci * ci - 1)), periodS: TAU / (n * (1 + 1.5 * k * (4 * ci * ci - 1))),
    };
  }
  /** Walker slots: [{ plane, raanDeg, u0Deg }] for T satellites, P planes, phasing F. */
  function walkerSlots(nSat, walker) {
    const T = Math.max(1, Math.round(nSat || 1));
    let P = 1, F = 0, type = 'delta';
    if (typeof walker === 'string') { const m = walker.match(/(\d+)\s*\/\s*(\d+)\s*\/\s*(\d+)/); if (m) { P = +m[2]; F = +m[3]; } if (/star/i.test(walker)) type = 'star'; }
    else if (walker && typeof walker === 'object') { P = walker.planes || walker.p || 1; F = walker.phase || walker.f || 0; type = walker.type || 'delta'; }
    P = Math.max(1, Math.min(T, Math.round(P)));
    const S = Math.ceil(T / P), spread = type === 'star' ? 180 : 360, out = [];
    for (let i = 0; i < T; i++) { const j = Math.floor(i / S), k = i % S; out.push({ plane: j, raanDeg: j * spread / P, u0Deg: k * 360 / S + j * F * 360 / T }); }
    return out;
  }
  function circularState(d, ms, slot) {
    const dt = (ms - d.epoch) / 1000;
    const O = (d.raanDeg + (slot ? slot.raanDeg : 0)) * D2R + d.raanDot * dt;
    const u = (d.u0Deg + (slot ? slot.u0Deg : 0)) * D2R + d.uDot * dt;
    const i = d.incDeg * D2R, cO = Math.cos(O), sO = Math.sin(O), cu = Math.cos(u), su = Math.sin(u), ci = Math.cos(i), si = Math.sin(i);
    const a = d.a, w = a * d.uDot;
    return {
      eci: [a * (cO * cu - sO * su * ci), a * (sO * cu + cO * su * ci), a * su * si],
      vel: [w * (-cO * su - sO * cu * ci), w * (-sO * su + cO * cu * ci), w * cu * si],
      raan: O,
    };
  }
  /** Orbit normal (ECI unit) of a circular plane. */
  const planeNormal = (raanRad, incDeg) => { const i = incDeg * D2R; return [Math.sin(raanRad) * Math.sin(i), -Math.cos(raanRad) * Math.sin(i), Math.cos(i)]; };
  /** Beta angle (deg) between the Sun and an orbit plane. */
  function betaDeg(raanDeg, incDeg, ms) {
    const s = sunEci(ms), h = planeNormal(raanDeg * D2R, incDeg);
    return Math.asin(Math.max(-1, Math.min(1, s.x * h[0] + s.y * h[1] + s.z * h[2]))) * R2D;
  }
  /** RAAN (deg) that gives a beta angle at a date (clamped to what the inclination allows). */
  function raanForBeta(beta, incDeg, ms) {
    const s = sunEci(ms), i = incDeg * D2R, rho = Math.hypot(s.x, s.y), phi = Math.atan2(s.y, s.x);
    const x = (Math.sin(beta * D2R) - s.z * Math.cos(i)) / Math.max(1e-9, rho * Math.sin(i));
    return ((phi + Math.asin(Math.max(-1, Math.min(1, x)))) * R2D + 720) % 360;
  }
  /** beta* beyond which a circular orbit sees no eclipse. */
  const betaStarDeg = hKm => Math.asin(RE / (RE + hKm)) * R2D;
  /** Cylindrical shadow test, ECI km position. */
  function inShadow(eci, ms) {
    const s = sunEci(ms), a = eci[0] * s.x + eci[1] * s.y + eci[2] * s.z;
    if (a > 0) return false;
    return Math.hypot(eci[0] - a * s.x, eci[1] - a * s.y, eci[2] - a * s.z) < RE;
  }
  /** Earth central angle (rad) of the visibility circle at minimum elevation. */
  const footprintAngle = (hKm, minElDeg = 10) => { const e = minElDeg * D2R; return Math.acos(RE * Math.cos(e) / (RE + hKm)) - e; };
  /** Elevation (deg) of a satellite (ECEF km) seen from a ground point (lat, lon). */
  function elevationDeg(satEcef, lat, lon) {
    const g = llToEcef(lat, lon, RE), d = [satEcef[0] - g[0], satEcef[1] - g[1], satEcef[2] - g[2]], n = Math.hypot(d[0], d[1], d[2]);
    const up = llToEcef(lat, lon, 1);
    return Math.asin((d[0] * up[0] + d[1] * up[1] + d[2] * up[2]) / n) * R2D;
  }

  /* ------------------------------------------------------------------ TLE (SGP4) */
  const recs = new Map();
  const epochOf = t => t._ms || (t._ms = Date.parse(t.epoch));
  /** Index of the closest TLE that is not in the future (the first one before the history starts). */
  function tleIndex(tles, ms) {
    let lo = 0, hi = tles.length - 1;
    if (ms <= epochOf(tles[0])) return 0;
    if (ms >= epochOf(tles[hi])) return hi;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (epochOf(tles[m]) <= ms) lo = m; else hi = m; }
    return lo;
  }
  function tleState(tles, ms) {
    const sat = (root && root.satellite) || (typeof globalThis !== 'undefined' && globalThis.satellite);
    if (!sat || !tles || !tles.length) return null;
    const i = tleIndex(tles, ms), t = tles[i], key = t.l1 + t.l2;
    if (!recs.has(key)) recs.set(key, sat.twoline2satrec(t.l1, t.l2));
    const pv = sat.propagate(recs.get(key), new Date(ms));
    if (!pv || !pv.position || isNaN(pv.position.x)) return null;
    const p = pv.position, v = pv.velocity;
    return { eci: [p.x, p.y, p.z], vel: [v.x, v.y, v.z], tle: t, ageDays: (ms - epochOf(t)) / 86400000 };
  }
  function tlePeriodS(tles, ms) {
    const t = tles[tleIndex(tles, ms)], n = parseFloat(t.l2.slice(52, 63)); // rev/day
    return n > 0 ? 86400 / n : 5700;
  }

  /* ------------------------------------------------------------------ one orbit = def + sampling */
  /** Normalise the first argument of setOrbit. */
  function define(spec) {
    spec = spec || {};
    if (spec.kind === 'tle') {
      const tles = (spec.tles || []).filter(t => t && t.l1 && t.l2).slice().sort((a, b) => epochOf(a) - epochOf(b));
      return { kind: 'tle', tles, slots: [{ plane: 0, raanDeg: 0, u0Deg: 0 }], planes: 1 };
    }
    const d = circularDef(spec);
    d.slots = walkerSlots(spec.nSat, spec.walker);
    d.planes = d.slots.reduce((m, s) => Math.max(m, s.plane + 1), 1);
    return d;
  }
  /** State of satellite k at ms: { eci, vel, ecef, lat, lon, altKm, sunlit } (km, km/s). */
  function stateAt(def, ms, k = 0) {
    const st = def.kind === 'tle' ? tleState(def.tles, ms) : circularState(def, ms, def.slots[k] || def.slots[0]);
    if (!st) return null;
    const g = gmst(ms), ecef = eciToEcef(st.eci, g), ll = ecefToLl(ecef);
    st.ecef = ecef; st.lat = ll.lat; st.lon = ll.lon; st.altKm = ll.r - RE; st.gmst = g;
    st.sunlit = !inShadow(st.eci, ms);
    return st;
  }
  const periodS = (def, ms) => (def.kind === 'tle' ? tlePeriodS(def.tles, ms) : def.periodS);
  /** Closed ring of a plane in ECI km (n points), centred on the current revolution. */
  function ring(def, ms, plane = 0, n = 240) {
    const out = new Float64Array(n * 3);
    if (def.kind === 'tle') {
      const P = periodS(def, ms) * 1000;
      for (let i = 0; i < n; i++) { const s = tleState(def.tles, ms - P / 2 + P * i / (n - 1)); if (s) out.set(s.eci, i * 3); else if (i) out.set(out.subarray(i * 3 - 3, i * 3), i * 3); }
      return out;
    }
    const slot = def.slots.find(s => s.plane === plane) || def.slots[0];
    const base = circularState(def, ms, slot), O = base.raan, inc = def.incDeg * D2R;
    const cO = Math.cos(O), sO = Math.sin(O), ci = Math.cos(inc), si = Math.sin(inc), a = def.a;
    for (let i = 0; i < n; i++) { const u = TAU * i / (n - 1), cu = Math.cos(u), su = Math.sin(u); out.set([a * (cO * cu - sO * su * ci), a * (sO * cu + cO * su * ci), a * su * si], i * 3); }
    return out;
  }

  const api = {
    RE, MU, J2, EPOCH0, jd, gmst, sunEci, subSolar, eciToEcef, toThree, llToEcef, llToThree, ecefToLl,
    circularDef, walkerSlots, circularState, planeNormal, betaDeg, raanForBeta, betaStarDeg, inShadow, footprintAngle, elevationDeg,
    tleIndex, tleState, define, stateAt, periodS, ring,
  };

  /* ================================================================== 3D (core.js gives ctx) */
  api.build3d = function build3d(ctx, id, spec, opts) {
    const THREE = ctx.THREE, R = 1 / RE;
    const def = define(spec);
    const o = Object.assign({ status: 'imagined', track: true, trail: null, swathKm: 0, shadow: false, label: '', footprint: 0, minElDeg: 10 }, opts || {});
    const nSat = def.slots.length;
    const trailRevs = o.trail != null ? Number(o.trail) : (nSat > 1 ? 0.12 : 3);
    const group = new THREE.Group(); group.name = 'orbit:' + id;           // Earth-fixed things (track, trail, sats)
    const ringGroup = new THREE.Group(); ringGroup.name = 'ring:' + id;      // inertial frame (rings)
    ctx.world.add(group); ctx.inertial.add(ringGroup);
    const col = ctx.statusColor(o.status), dash = ctx.statusDash(o.status), alpha = ctx.statusAlpha(o.status);
    let emphasis = 1, hoverK = 0;

    // rings, one per plane (max 24 drawn)
    const rings = [];
    for (let p = 0; p < Math.min(def.planes, 24); p++) {
      const L = ctx.line({ color: col, width: dash === 'dotted' ? 2 : 1.6, opacity: 0.9 * alpha, dash, shadow: true, capacity: 241 });
      ringGroup.add(L.mesh); rings.push({ plane: p, line: L, at: -1e15, pts: null });
    }
    // ground track (Earth-fixed, on the surface)
    const track = o.track && nSat <= 3 ? ctx.line({ color: col, width: 1.25, opacity: 0.55 * alpha, dash, capacity: 1200 }) : null;
    if (track) group.add(track.mesh);
    // trails (Earth-fixed, at altitude, fading)
    const trails = [];
    for (let k = 0; k < Math.min(nSat, 64); k++) { const L = ctx.line({ color: col, width: 2, opacity: alpha, dash: 'solid', shadow: true, capacity: 1500, fade: true }); group.add(L.mesh); trails.push(L); }
    // markers
    const markers = ctx.markers({ count: nSat, color: col, size: nSat > 1 ? 7 : 10 });
    group.add(markers.points);
    // ghost: the same markers drawn through the Earth, dimmed, so a satellite on the far side stays findable
    const ghost = ctx.markers({ count: nSat, color: col, size: nSat > 1 ? 6 : 9, ghost: true }); ghost.set_opacity(0.38); group.add(ghost.points);

    const states = new Array(nSat).fill(null);
    let trackAt = -1e15;
    const cache = new Map(); // time-grid -> ECEF km
    function ecefAt(ms, k) { const key = k + ':' + ms; let v = cache.get(key); if (!v) { const s = stateAt(def, ms, k); v = s ? s.ecef : null; cache.set(key, v); } return v; }

    function update(ms, view) {
      const P = periodS(def, ms) * 1000;
      // rings: rebuild every 1/20 period of simulated time (node drift, TLE change)
      rings.forEach(r => {
        if (Math.abs(ms - r.at) > P / 20) {
          const pts = ring(def, ms, r.plane, 241);
          const arr = new Float32Array(pts.length);
          for (let i = 0; i < pts.length; i += 3) { arr[i] = pts[i] * R; arr[i + 1] = pts[i + 2] * R; arr[i + 2] = -pts[i + 1] * R; }
          r.line.setPoints(arr); r.at = ms; r.pts = arr;
        }
      });
      // satellites
      const step = Math.max(10000, Math.round(P / 180 / 1000) * 1000);
      if (cache.size > 6000) cache.clear();
      for (let k = 0; k < nSat; k++) {
        const s = stateAt(def, ms, k); states[k] = s;
        if (!s) { markers.set(k, null); ghost.set(k, null); continue; }
        const w = toThree(s.ecef, R);
        markers.set(k, w, s.sunlit ? 1 : 0.45); ghost.set(k, w, 1);
        const L = trails[k];
        if (L) {
          const span = view.reduced ? P * Math.max(trailRevs, nSat > 1 ? 0.3 : 1) : P * trailRevs;
          if (span <= 0) { L.mesh.visible = false; continue; }
          L.mesh.visible = true;
          const t0 = Math.floor((ms - span) / step) * step, pts = [], fade = [];
          for (let t = t0; t < ms; t += step) { const e = ecefAt(t, k); if (!e) continue; pts.push(...toThree(e, R)); fade.push(view.reduced ? 0.7 : Math.pow(Math.max(0, 1 - (ms - t) / span), 1.6)); }
          pts.push(...w); fade.push(1);
          L.setPoints(new Float32Array(pts), new Float32Array(fade));
        }
      }
      // ground track: -1/2 .. +1 revolution (whole day in reduced motion), rebuilt every step
      if (track && Math.abs(ms - trackAt) >= step) {
        trackAt = ms;
        const back = view.reduced ? P * 3 : P * 0.5, fwd = view.reduced ? P * 3 : P * 1.0, pts = [];
        const st = step * 0.5;
        for (let t = Math.floor((ms - back) / st) * st; t <= ms + fwd; t += st) { const s = stateAt(def, t, 0); if (!s) continue; const ll = ecefToLl(s.ecef); pts.push(...llToThree(ll.lat, ll.lon, 1.0016)); }
        track.setPoints(new Float32Array(pts));
      }
    }
    function setEmphasis(k, hover) {
      emphasis = k; hoverK = hover || 0;
      const a = alpha * k;
      rings.forEach(r => r.line.set({ opacity: 0.9 * a, width: (dash === 'dotted' ? 2 : 1.6) + 1.2 * hoverK }));
      if (track) track.set({ opacity: 0.55 * a });
      trails.forEach(L => L.set({ opacity: a, width: 2 + 1 * hoverK }));
      markers.set_opacity(Math.max(0.35, k), 1 + 0.35 * hoverK); ghost.set_opacity(0.38 * Math.max(0.35, k));
    }
    function pickables() {
      const list = [];
      for (let k = 0; k < nSat; k++) if (states[k]) list.push({ kind: 'sat', id: nSat > 1 ? id + ':' + k : id, orbit: id, world: toThree(states[k].ecef, R), r: 14 });
      rings.forEach(r => { if (r.pts) list.push({ kind: 'orbit', id, poly: r.pts, inertial: true, r: 7 }); });
      return list;
    }
    function dispose() { ctx.world.remove(group); ctx.inertial.remove(ringGroup); ctx.disposeTree(group); ctx.disposeTree(ringGroup); }
    return { id, def, opts: o, group, ringGroup, update, setEmphasis, pickables, dispose, state: k => states[k || 0], color: col, get emphasis() { return emphasis; } };
  };

  return api;
});
