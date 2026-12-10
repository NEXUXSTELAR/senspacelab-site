/* SenSpaceLab — pure engine for the "Plus haut, plus lent" simulation (Kepler's third law, circular orbits).
 * Builds on GLPhysics (physics.js). No DOM. UMD: window.GLKepler in the browser, module.exports in Node.
 * Tests: tests/unit/kepler.test.js
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./physics.js'));
  else root.GLKepler = factory(root.GLPhysics);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  const H_MIN = 200, H_MAX = 40000; // km, slider bounds of the simulation

  /** Everything the page shows about a circular orbit at altitude h (km). */
  function orbit(hKm) {
    const r = P.C.R_EARTH + hKm, T = P.period(hKm), v = P.circularSpeed(hKm);
    return { h: hKm, r, T, v, vKmh: v * 3600, revsPerDay: P.revsPerDay(hKm), t2r3: T * T / (r * r * r) };
  }
  /** Kepler's third law constant for the Earth: T^2 / r^3 = 4 pi^2 / GM (s^2/km^3). */
  function keplerConstant() { return 4 * Math.PI * Math.PI / P.C.MU_EARTH; }
  /** Altitude (km) of a circular orbit making n revolutions per day (86 400 s). */
  function altitudeForRevsPerDay(n) { return P.altitudeForPeriod(86400 / n); }
  /** Geostationary check: period equal to one sidereal day within tolS seconds. */
  function isGeostationary(hKm, tolS = 900) { return Math.abs(P.period(hKm) - P.C.SIDEREAL_DAY) <= tolS; }
  /** Period ratio T_B / T_A = (r_B / r_A)^(3/2). */
  function periodRatio(hA, hB) { return ((P.C.R_EARTH + hB) / (P.C.R_EARTH + hA)) ** 1.5; }
  /** Radius ratio r_B / r_A. */
  function radiusRatio(hA, hB) { return (P.C.R_EARTH + hB) / (P.C.R_EARTH + hA); }

  /** Logarithmic slider: u in [0, 1] -> altitude in [H_MIN, H_MAX] (fine steps in low orbit, coarse far away). */
  function altitudeFromSlider(u) { return H_MIN * (H_MAX / H_MIN) ** Math.min(1, Math.max(0, u)); }
  function sliderFromAltitude(h) { return Math.log(h / H_MIN) / Math.log(H_MAX / H_MIN); }

  /** Split a duration (s) into { d, h, m } rounded to the minute. */
  function splitDuration(s) {
    let m = Math.round(s / 60); const d = Math.floor(m / 1440); m -= d * 1440; const h = Math.floor(m / 60); m -= h * 60;
    return { d, h, m };
  }

  return { H_MIN, H_MAX, orbit, keplerConstant, altitudeForRevsPerDay, isGeostationary, periodRatio, radiusRatio, altitudeFromSlider, sliderFromAltitude, splitDuration };
});
