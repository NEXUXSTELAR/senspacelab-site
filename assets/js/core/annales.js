/* SenSpaceLab — worked solutions of the two "satellite" exercises of the Senegalese Bac 2026 (first group).
 * Pure functions, no DOM. Classic <script> (window.GLAnnales) and CommonJS (tests/unit/annales.test.js).
 *
 * Sources (texts read in full on 3/12/2026, Office du Bac):
 *  - Bac S2-S2A-S4-S5 2026, sciences physiques, exercise 3 "Gravitation universelle" (Sahel-Sat, h = 600 km)
 *    https://officedubac.sn/wp-content/uploads/2026/06/SCIENCES-PHYSIQUES-S2-1ER-GR-26.pdf
 *  - Bac STIDD 2026, sciences physiques, exercise 3 (GAINDESAT-1A, h = 500 km)
 *    https://officedubac.sn/wp-content/uploads/2026/06/SCIENCES-PHYSIQUES-1er-gr-2026_STIDD.pdf
 * The data below are the values given in each statement (SI units), NOT SenSpaceLab's WGS-84 constants:
 * a student must find the answers expected with the exam's own data. These are SenSpaceLab's corrections, not official ones.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GLAnnales = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const TWO_PI = 2 * Math.PI;

  const S2_DATA = Object.freeze({ RT: 6370e3, MT: 5.97e24, T0: 86164, G: 6.67e-11, g0: 9.8, m: 500, h: 600e3 });
  const STIDD_DATA = Object.freeze({ RT: 6370e3, MT: 5.97e24, K: 6.67e-11, g0: 9.8, m: 1, h: 500e3, years: 3 });
  const YEAR_S = 365.25 * 86400;

  /** Field at altitude h from the surface value: g = g0 RT² / (RT + h)². */
  const fieldAt = (g0, RT, h) => g0 * RT * RT / (RT + h) ** 2;
  /** Circular speed with g0: v = RT sqrt(g0 / (RT + h)). */
  const speedG0 = (g0, RT, h) => RT * Math.sqrt(g0 / (RT + h));
  /** Period T = 2π (RT + h) / v. */
  const periodG0 = (g0, RT, h) => TWO_PI * (RT + h) / speedG0(g0, RT, h);
  /** Kepler constant T² / r³ = 4π² / (g0 RT²). */
  const keplerG0 = (g0, RT) => 4 * Math.PI ** 2 / (g0 * RT * RT);
  /** Altitude of the orbit of period T: r = (g0 RT² T² / 4π²)^(1/3), H = r - RT. */
  const altitudeForPeriodG0 = (g0, RT, T) => Math.cbrt(g0 * RT * RT * T * T / (4 * Math.PI ** 2)) - RT;
  /** Mechanical energy of a circular orbit: Em = -G M m / (2 r). */
  const mechEnergy = (GM, m, r) => -GM * m / (2 * r);

  /** Bac S2 2026, exercise 3 (Sahel-Sat). */
  function solveS2(d = S2_DATA) {
    const r1 = d.RT + d.h;
    const v = speedG0(d.g0, d.RT, d.h);
    const T = periodG0(d.g0, d.RT, d.h);
    const k = keplerG0(d.g0, d.RT);
    const H = altitudeForPeriodG0(d.g0, d.RT, d.T0);
    const r2 = d.RT + H;
    const GM = d.G * d.MT;
    const Em1 = mechEnergy(GM, d.m, r1), Em2 = mechEnergy(GM, d.m, r2);
    return { r1, v, T, k, H, r2, Em1, Em2, W: Em2 - Em1 };
  }

  /** Bac STIDD 2026, exercise 3 (GAINDESAT-1A as described by the statement). */
  function solveSTIDD(d = STIDD_DATA) {
    const r = d.RT + d.h;
    const gH = fieldAt(d.g0, d.RT, d.h);
    const F = d.m * gH;
    const V = speedG0(d.g0, d.RT, d.h);
    const T = periodG0(d.g0, d.RT, d.h);
    const N = d.years * YEAR_S / T;           // revolutions during the duration given by the statement
    const Ek = d.K * d.MT * d.m / (2 * r);    // 3.4: Ek = K MT m / (2 r)
    const EpK = -d.K * d.MT * d.m / r;        // 3.5 definition
    const Ep = -d.m * d.g0 * d.RT * d.RT / r; // 3.5.2: Ep = -m g0 RT² / (RT + h)
    const Em = Ep / 2;                        // 3.5.3: Em = Ek + Ep = -m g0 RT² / (2 (RT + h))
    return { r, gH, F, V, T, N, Ek, EpK, Ep, Em };
  }

  return { S2_DATA, STIDD_DATA, YEAR_S, fieldAt, speedG0, periodG0, keplerG0, altitudeForPeriodG0, mechEnergy, solveS2, solveSTIDD };
});
