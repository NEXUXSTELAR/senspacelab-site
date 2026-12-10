/* SenSpaceLab — Doppler shift along a satellite pass of any maximum elevation (pure, testable).
 * Lesson D5 « Doppler et suivi d’un passage » (lot cours-d1). No DOM.
 * UMD: window.GLDoppler in the browser (needs GLPhysics and GLRadio loaded first), module.exports in Node.
 *
 * Model (hypotheses H, written on the lesson): circular orbit of altitude h, spherical Earth, Earth rotation ignored.
 * The satellite runs on a great circle whose closest point is at the central angle λmin from the station:
 *   cos ψ(u) = cos λmin cos u        (ψ: central angle station / sub-satellite point, u: angle along the orbit from
 *                                     the closest point, negative while the satellite comes, positive while it goes)
 *   d² = R² + r² − 2 R r cos ψ,      ḋ = R v cos λmin sin u / d   (v = √(μ/r), u̇ = v/r)
 *   Δf = −f ḋ / c                     (first order in v/c: GLPhysics.doppler)
 * λmin = GLRadio.centralAngleDeg(maxEl, h): with maxEl = 90° the pass goes overhead and every value equals the overhead
 * model of radiolink.js (checked by tests/unit/cours-d1.test.js).
 *
 *   boundHz(fMHz, hKm)                       f v / c: the shift if the whole orbital speed were radial (upper bound)
 *   uRiseDeg(hKm, maxElDeg, minElDeg)        |u| at which the satellite crosses minEl (0 if the pass never reaches it)
 *   at(hKm, fMHz, maxElDeg, uDeg)            { u, el, d, rr, shiftHz, t } at one point of the pass (t in s from the top)
 *   shiftAtElevation(hKm, fMHz, maxElDeg, elDeg, side)  shift (Hz) when the satellite is at elDeg, side −1 rising / +1 setting
 *   curve(hKm, fMHz, maxElDeg, minElDeg, n)  [{ t, el, shiftHz, rr }] from rise to set
 *   summary(hKm, fMHz, maxElDeg, minElDeg)   { durationS, maxShiftHz, spanHz, maxRateHzS }
 *   fractionInBand(hKm, fMHz, maxElDeg, minElDeg, tuneHz, bwHz)  part of the pass (time) when the signal stays inside a
 *                                            receiver of bandwidth bwHz tuned tuneHz away from the nominal frequency
 *
 * Units: km, s, degrees, MHz in, Hz out.
 */
(function (root, factory) {
  const node = typeof module === 'object' && module.exports;
  const P = node ? require('./physics.js') : root.GLPhysics;
  const R = node ? require('./radiolink.js') : root.GLRadio;
  const api = factory(P, R);
  if (node) module.exports = api; else root.GLDoppler = api;
})(typeof self !== 'undefined' ? self : this, function (P, Rl) {
  'use strict';
  const D2R = Math.PI / 180, R2D = 180 / Math.PI, RE = P.C.R_EARTH, C = P.C.C_LIGHT;

  function boundHz(fMHz, hKm) { return fMHz * 1e6 * P.circularSpeed(hKm) / C; }
  const lamMin = (hKm, maxElDeg) => Rl.centralAngleDeg(Math.min(90, maxElDeg), hKm) * D2R;
  /** angle along the orbit (deg) where the elevation equals minEl */
  function uRiseDeg(hKm, maxElDeg, minElDeg = 0) {
    if (minElDeg > maxElDeg) return 0;
    const lm = lamMin(hKm, maxElDeg), psi = Rl.centralAngleDeg(minElDeg, hKm) * D2R;
    const c = Math.cos(psi) / Math.cos(lm);
    return c >= 1 ? 0 : Math.acos(c) * R2D;
  }
  function at(hKm, fMHz, maxElDeg, uDeg) {
    const r = RE + hKm, v = P.circularSpeed(hKm), lm = lamMin(hKm, maxElDeg), u = uDeg * D2R;
    const cpsi = Math.cos(lm) * Math.cos(u);
    const d = Math.sqrt(RE * RE + r * r - 2 * RE * r * cpsi);
    const rr = RE * v * Math.cos(lm) * Math.sin(u) / d;
    const psi = Math.acos(Math.max(-1, Math.min(1, cpsi)));
    const el = Rl.elevationFromCentralAngle(psi * R2D, hKm);
    return { u: uDeg, el, d, rr, shiftHz: P.doppler(fMHz * 1e6, rr) - fMHz * 1e6, t: u * r / v };
  }
  function shiftAtElevation(hKm, fMHz, maxElDeg, elDeg, side = -1) {
    return at(hKm, fMHz, maxElDeg, (side < 0 ? -1 : 1) * uRiseDeg(hKm, maxElDeg, Math.min(elDeg, maxElDeg))).shiftHz;
  }
  function curve(hKm, fMHz, maxElDeg, minElDeg = 0, n = 121) {
    const u0 = uRiseDeg(hKm, maxElDeg, minElDeg), out = [];
    for (let k = 0; k < n; k++) { const u = -u0 + 2 * u0 * k / (n - 1); const s = at(hKm, fMHz, maxElDeg, u); out.push({ t: s.t + (u0 * D2R) * (RE + hKm) / P.circularSpeed(hKm), el: s.el, shiftHz: s.shiftHz, rr: s.rr }); }
    return out;
  }
  function summary(hKm, fMHz, maxElDeg, minElDeg = 0) {
    const u0 = uRiseDeg(hKm, maxElDeg, minElDeg), r = RE + hKm, v = P.circularSpeed(hKm);
    const durationS = 2 * u0 * D2R * r / v;
    const edge = at(hKm, fMHz, maxElDeg, -u0);
    // the steepest slope is at the top of the pass (u = 0): numerical derivative over ±0.01°
    const du = 0.01, a = at(hKm, fMHz, maxElDeg, -du), b = at(hKm, fMHz, maxElDeg, du);
    const maxRateHzS = Math.abs(b.shiftHz - a.shiftHz) / (b.t - a.t);
    if (!(durationS > 0)) return { durationS: 0, maxShiftHz: 0, spanHz: 0, maxRateHzS: 0 };
    return { durationS, maxShiftHz: Math.abs(edge.shiftHz), spanHz: 2 * Math.abs(edge.shiftHz), maxRateHzS };
  }
  function fractionInBand(hKm, fMHz, maxElDeg, minElDeg, tuneHz, bwHz) {
    const c = curve(hKm, fMHz, maxElDeg, minElDeg, 401);
    if (c.length < 2) return 0;
    return c.filter(p => Math.abs(p.shiftHz - tuneHz) <= bwHz / 2).length / c.length;
  }
  return { boundHz, uRiseDeg, at, shiftAtElevation, curve, summary, fractionInBand };
});
