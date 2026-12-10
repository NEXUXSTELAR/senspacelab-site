/* SenSpaceLab — simplified nodal thermal model of the mission studio (window.GLThermal). Pure, no DOM, no random numbers.
 * Classic <script> (needs GLPhysics and GLEnergie loaded first) and CommonJS (tests/unit/thermal.test.js).
 *
 * One isothermal node (the satellite) or two nodes (body + battery linked by a conductance G):
 *   m c dT/dt = alpha S A_s * lit + alpha a S F A_s * cos(z) * lit + eps q_IR F A_s + Q_int - eps sigma A T^4
 * (Gilmore, "Spacecraft Thermal Control Handbook", vol. 1, 2nd ed., 2002, ch. 2 ; Wertz et al., "The New SMAD", 2011,
 * thermal chapter). A_s: area facing each source (default A / 4, the mean projected area of a convex body, Cauchy),
 * A: radiating area, F = (R / (R + h))^2: simplified view factor of the Earth.
 * Constants: sigma = 5.670374419e-8 W m-2 K-4 (CODATA 2018) ; Bond albedo 0.294 and black-body temperature 254.0 K of the
 * Earth (NASA Earth Fact Sheet, opened on 4/12/2026), so q_IR = sigma 254^4 = 236 W/m2 ; S = 1 361 W/m2 (physics.js).
 * Domain: order of magnitude for a small satellite with one temperature (or two); no gradients inside, no orientation
 * of each face, albedo taken at the subsolar point (cos z = 1) unless given, cylindrical shadow. Absorptivity,
 * emissivity, masses, heat capacities and dissipations are inputs (hypotheses of the mission file).
 */
(function (root, factory) {
  const node = typeof module === 'object' && module.exports;
  const api = node ? factory(require('./physics.js'), require('./energie.js')) : factory(root.GLPhysics, root.GLEnergie);
  if (node) module.exports = api;
  else root.GLThermal = api;
})(typeof self !== 'undefined' ? self : this, function (P, E) {
  'use strict';
  const SIGMA = 5.670374419e-8;          // W m-2 K-4, CODATA 2018
  const ALBEDO = 0.294;                  // Bond albedo of the Earth, NASA Earth Fact Sheet
  const EARTH_TBB = 254.0;               // K, black-body temperature of the Earth, same sheet
  const Q_IR = SIGMA * Math.pow(EARTH_TBB, 4); // 236 W/m2
  const K0 = 273.15;

  /** View factor of the Earth, simplified: (R / (R + h))^2. */
  function viewFactor(hKm) { return Math.pow(P.C.R_EARTH / (P.C.R_EARTH + hKm), 2); }

  function read(params) {
    const p = params || {};
    const A = p.areaM2;
    return {
      alpha: p.alpha, eps: p.eps, A, As: p.areaSourceM2 != null ? p.areaSourceM2 : A / 4,
      S: p.solarWm2 != null ? p.solarWm2 : P.C.SOLAR_CONSTANT,
      albedo: p.albedo != null ? p.albedo : ALBEDO, qIR: p.irWm2 != null ? p.irWm2 : Q_IR,
      cosZ: p.albedoCos != null ? p.albedoCos : 1,
      F: p.viewFactor != null ? p.viewFactor : viewFactor(p.hKm || 0),
      qInt: p.qIntW || 0, mc: (p.massKg || 0) * (p.cJkgK || 0),
    };
  }
  /** Absorbed power (W) for a lit fraction (0 = shadow, 1 = sunlight), internal dissipation included. */
  function heatIn(params, lit) {
    const r = read(params), l = lit == null ? 1 : +lit;
    const sun = r.alpha * r.S * r.As * l;
    const alb = r.alpha * r.albedo * r.S * r.F * r.As * r.cosZ * l;
    const ir = r.eps * r.qIR * r.F * r.As;
    return { sun, albedo: alb, ir, internal: r.qInt, total: sun + alb + ir + r.qInt };
  }
  /** Equilibrium temperature (K) of a node absorbing qW and radiating eps sigma A T^4. */
  function equilibriumK(qW, eps, areaM2) { return Math.pow(qW / (eps * SIGMA * areaM2), 0.25); }

  /** Steady state, 'hot' (sunlight + albedo + IR) or 'cold' (shadow: IR + internal). Returns { K, C, q }. */
  function steady(params, kase) {
    const r = read(params), q = heatIn(params, kase === 'cold' ? 0 : 1);
    const K = equilibriumK(q.total, r.eps, r.A);
    return { K, C: K - K0, q };
  }
  /** Thermal time constant (s) around temperature TK: m c / (4 eps sigma A T^3). */
  function timeConstantS(params, TK) { const r = read(params); return r.mc / (4 * r.eps * SIGMA * r.A * Math.pow(TK, 3)); }

  /** Sunlit function for a circular orbit (same phase convention as energie.inShadow: shadow centred on half an orbit). */
  function orbitSunlitFn(hKm, betaDeg) {
    const T = P.period(hKm), f = P.eclipseFraction(hKm, betaDeg || 0);
    return t => (E.inShadow(t / T, f) ? 0 : 1);
  }

  /**
   * Transient of one node, fourth-order Runge-Kutta. sunlitFn(t) -> 0..1 (or boolean). params.T0C: start temperature
   * (default: equilibrium of the mean absorbed power over the first period of sampling). Returns { samples, minC, maxC, endC }.
   */
  function transient(params, sunlitFn, durationS, dtS) {
    const r = read(params), dt = dtS || 10, lit = t => +sunlitFn(t);
    if (!(r.mc > 0)) throw new Error('GLThermal.transient: massKg et cJkgK sont nécessaires');
    const dTdt = (t, T) => (heatIn(params, lit(t)).total - r.eps * SIGMA * r.A * Math.pow(T, 4)) / r.mc;
    let T;
    if (params.T0C != null) T = params.T0C + K0;
    else { let s = 0, n = 0; for (let t = 0; t < Math.min(durationS, 6000); t += 60) { s += heatIn(params, lit(t)).total; n++; } T = equilibriumK(s / n, r.eps, r.A); }
    const samples = [{ t: 0, C: T - K0 }];
    let minC = T - K0, maxC = T - K0;
    for (let t = 0; t < durationS - 1e-9; t += dt) {
      const h = Math.min(dt, durationS - t);
      const k1 = dTdt(t, T), k2 = dTdt(t + h / 2, T + h * k1 / 2), k3 = dTdt(t + h / 2, T + h * k2 / 2), k4 = dTdt(t + h, T + h * k3);
      T += h * (k1 + 2 * k2 + 2 * k3 + k4) / 6;
      const c = T - K0; samples.push({ t: t + h, C: c });
      if (c < minC) minC = c; if (c > maxC) maxC = c;
    }
    return { samples, minC, maxC, endC: T - K0 };
  }

  /**
   * Two nodes: body (external fluxes, radiates) and battery (params.battery: { massKg, cJkgK, qIntW }) linked by G (W/K).
   * Without sunlitFn: steady 'hot' and 'cold' states, battery = body + Q_bat / G.
   * With sunlitFn, durationS, dtS: transient of both nodes (RK4), samples { t, bodyC, batC }.
   */
  function twoNode(params, G, sunlitFn, durationS, dtS) {
    const r = read(params), bat = params.battery || {};
    const qBat = bat.qIntW || 0;
    const steadyOf = kase => {
      const q = heatIn(params, kase === 'cold' ? 0 : 1).total + qBat;
      const body = equilibriumK(q, r.eps, r.A);
      return { bodyC: body - K0, batC: body + qBat / G - K0 };
    };
    if (!sunlitFn) return { hot: steadyOf('hot'), cold: steadyOf('cold') };
    const mcBat = (bat.massKg || 0) * (bat.cJkgK || 0), dt = dtS || 10;
    if (!(r.mc > 0) || !(mcBat > 0)) throw new Error('GLThermal.twoNode: masses et capacités thermiques nécessaires');
    const f = (t, Tb, Tc) => {
      const flow = G * (Tc - Tb);
      return [(heatIn(params, +sunlitFn(t)).total + flow - r.eps * SIGMA * r.A * Math.pow(Tb, 4)) / r.mc, (qBat - flow) / mcBat];
    };
    const s0 = steadyOf('hot'), s1 = steadyOf('cold');
    let Tb = (params.T0C != null ? params.T0C : (s0.bodyC + s1.bodyC) / 2) + K0, Tc = Tb + qBat / G;
    const samples = [{ t: 0, bodyC: Tb - K0, batC: Tc - K0 }];
    for (let t = 0; t < durationS - 1e-9; t += dt) {
      const h = Math.min(dt, durationS - t);
      const a = f(t, Tb, Tc), b = f(t + h / 2, Tb + h * a[0] / 2, Tc + h * a[1] / 2);
      const c = f(t + h / 2, Tb + h * b[0] / 2, Tc + h * b[1] / 2), d = f(t + h, Tb + h * c[0], Tc + h * c[1]);
      Tb += h * (a[0] + 2 * b[0] + 2 * c[0] + d[0]) / 6; Tc += h * (a[1] + 2 * b[1] + 2 * c[1] + d[1]) / 6;
      samples.push({ t: t + h, bodyC: Tb - K0, batC: Tc - K0 });
    }
    const bodies = samples.map(s => s.bodyC), bats = samples.map(s => s.batC);
    return { samples, body: { minC: Math.min(...bodies), maxC: Math.max(...bodies) }, battery: { minC: Math.min(...bats), maxC: Math.max(...bats) } };
  }

  /** Check of a temperature range against limits { min, max } (°C): 'ok' | 'ko' with the margins. */
  function check(minC, maxC, limits) {
    const lo = minC - limits.min, hi = limits.max - maxC;
    return { status: lo >= 0 && hi >= 0 ? 'ok' : 'ko', coldMarginC: lo, hotMarginC: hi };
  }

  return { SIGMA, ALBEDO, EARTH_TBB, Q_IR, K0, viewFactor, heatIn, equilibriumK, steady, timeConstantS, orbitSunlitFn, transient, twoNode, check };
});
