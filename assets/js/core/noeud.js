/* SenSpaceLab — one-node thermal balance of a CubeSat with plain arguments (window.GLNoeud), lesson D10.
 * Pure, no DOM. A thin layer over GLThermal (core/thermal.js, tested) so that a lesson can call it with numbers only,
 * plus the six face temperatures of the real GaindéSat-1A frame (GLBeacon). Classic <script> (needs GLPhysics,
 * GLEnergie, GLThermal, GLBeacon loaded first) and CommonJS (tests/unit/cours-d2.test.js).
 *
 * Node: alpha S A_s (1 + a F cos z) + eps q_IR F A_s + Q_int = eps sigma A T^4, A_s = A / 4 (GLThermal hypotheses).
 * Default body: a 1U CubeSat, six faces of 10 cm x 10 cm (CubeSat Design Specification), A = 0.06 m2.
 * Mass and heat capacity of the transient are hypotheses (1 kg, 900 J/kg/K: aluminium), written in the lesson.
 */
(function (root, factory) {
  const node = typeof module === 'object' && module.exports;
  const api = node
    ? factory(require('./physics.js'), require('./thermal.js'), require('./beacon.js'))
    : factory(root.GLPhysics, root.GLThermal, root.GLBeacon);
  if (node) module.exports = api;
  else root.GLNoeud = api;
})(typeof self !== 'undefined' ? self : this, function (P, T, B) {
  'use strict';
  const AREA_1U = 0.06;                     // m2, 6 faces of 0.1 m x 0.1 m
  const H = { massKg: 1, cJkgK: 900 };      // hypotheses of the transient
  const FACE_KEYS = ['temp_x_plus', 'temp_x_minus', 'temp_y_plus', 'temp_y_minus', 'temp_z_plus', 'temp_z_minus'];

  const params = (hKm, alpha, eps, qIntW, areaM2) => ({ alpha: +alpha, eps: +eps, areaM2: areaM2 || AREA_1U, qIntW: +qIntW || 0, hKm: +hKm });

  /** Equilibrium temperature (°C) in sunlight ('hot') or in the Earth's shadow ('cold'). */
  function equilibriumC(hKm, alpha, eps, qIntW, kase, areaM2) { return T.steady(params(hKm, alpha, eps, qIntW, areaM2), kase === 'cold' ? 'cold' : 'hot').C; }
  /** Absorbed powers (W) of the node in sunlight: { sun, albedo, ir, internal, total }. */
  function heatInW(hKm, alpha, eps, qIntW, lit, areaM2) { return T.heatIn(params(hKm, alpha, eps, qIntW, areaM2), lit == null ? 1 : lit); }
  /** Radiated power (W) at temperature tC: eps sigma A T^4. */
  function radiatedW(eps, tC, areaM2) { const K = tC + T.K0; return eps * T.SIGMA * (areaM2 || AREA_1U) * K * K * K * K; }
  /** Thermal time constant (min) around the hot equilibrium, with the mass and heat capacity of the hypotheses. */
  function timeConstantMin(hKm, alpha, eps, qIntW, massKg, cJkgK) {
    const p = Object.assign(params(hKm, alpha, eps, qIntW), { massKg: massKg || H.massKg, cJkgK: cJkgK || H.cJkgK });
    return T.timeConstantS(p, T.steady(p, 'hot').K) / 60;
  }
  /**
   * Temperature over a circular orbit (beta angle betaDeg): transient over `orbits` periods, statistics of the last one.
   * Returns { minC, maxC, meanC, samples: [{ tMin, C }] of the last period, periodMin }.
   */
  function orbitC(hKm, alpha, eps, qIntW, betaDeg, orbits, massKg, cJkgK) {
    const p = Object.assign(params(hKm, alpha, eps, qIntW), { massKg: massKg || H.massKg, cJkgK: cJkgK || H.cJkgK });
    const per = P.period(hKm), n = orbits || 4, dt = 20;
    const r = T.transient(p, T.orbitSunlitFn(hKm, betaDeg || 0), n * per, dt);
    const last = r.samples.filter(s => s.t >= (n - 1) * per - 1e-9);
    const cs = last.map(s => s.C);
    return { minC: Math.min(...cs), maxC: Math.max(...cs), meanC: cs.reduce((a, b) => a + b, 0) / cs.length,
      samples: last.map(s => ({ tMin: (s.t - (n - 1) * per) / 60, C: s.C })), periodMin: per / 60 };
  }
  /** Fourth root of alpha / eps: the factor by which the colour of the skin multiplies the sunlit temperature (K). */
  function alphaEpsFactor(alpha, eps) { return Math.pow(alpha / eps, 0.25); }

  /** Face temperatures (°C) of a beacon (hex string or octets), read with the field table of GLBeacon. */
  function faces(input) {
    const bytes = typeof input === 'string' ? B.parseHex(input) : input;
    const out = {};
    for (const k of FACE_KEYS) { const f = B.FIELDS.find(x => x.key === k); out[k] = B.value(bytes, f); }
    return out;
  }
  /** { min, max, mean, spread } of the six face temperatures of a beacon. */
  function faceRange(input) {
    const v = Object.values(faces(input));
    const min = Math.min(...v), max = Math.max(...v);
    return { min, max, mean: v.reduce((a, b) => a + b, 0) / v.length, spread: max - min };
  }
  /** Constants of the model, by name (shown in « D'où viennent les chiffres ? »). */
  function constant(name, hKm) {
    const C = { S: P.C.SOLAR_CONSTANT, albedo: T.ALBEDO, qIR: T.Q_IR, sigma: T.SIGMA, area: AREA_1U, F: T.viewFactor(hKm || 500) };
    return C[name];
  }

  return { AREA_1U, H, FACE_KEYS, equilibriumC, heatInW, radiatedW, timeConstantMin, orbitC, alphaEpsFactor, faces, faceRange, constant };
});
