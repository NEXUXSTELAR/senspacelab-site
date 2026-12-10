/* SenSpaceLab — pointing budget and B-dot detumbling with plain arguments (window.GLPointage), lesson D11.
 * Pure, no DOM. Combines GLAdcs (core/adcs.js, tested: field of a dipole Earth, B-dot time constant, ground error)
 * and GLPhysics / GLMission (pixel on the ground, swath). Classic <script> (needs GLPhysics, GLMission, GLAdcs first)
 * and CommonJS (tests/unit/cours-d2.test.js).
 *
 * B-dot (order of magnitude, same model as GLAdcs.detumbleTimeS): omega(t) = omega0 exp(-t / tau), tau = I / (k B^2).
 * Pointing: ground error dx = h tan(e) (GLAdcs.geolocationErrorKm); swath = px x GSD (GLMission.cameraInfo);
 * a target aimed at the centre stays in the image while dx <= swath / 2, so e_max = atan(swath / (2 h)).
 * Domain: flat Earth under the satellite (small angles near nadir), circular orbit, dipole field.
 * Detumbling hypotheses of the lesson (H): 1U of 1.33 kg, I = m s^2 / 6 = 0.0022 kg m2 ; gain k chosen so that tau is a
 * few orbits ; these are not GaindéSat-1A values (its attitude control is not published).
 */
(function (root, factory) {
  const node = typeof module === 'object' && module.exports;
  const api = node
    ? factory(require('./physics.js'), require('./mission.js'), require('./adcs.js'))
    : factory(root.GLPhysics, root.GLMission, root.GLAdcs);
  if (node) module.exports = api;
  else root.GLPointage = api;
})(typeof self !== 'undefined' ? self : this, function (P, M, A) {
  'use strict';
  const R2D = 180 / Math.PI;
  const H = { inertiaKgM2: 0.0022, gain: 300, omega0DegS: 10, latDeg: 15 };   // hypotheses (H) of the diagram

  /** Swath (km) of a push-broom camera: px pixels of GSD(h, pixelUm, focalMm). */
  function swathKm(hKm, pixelUm, focalMm, px) { return M.cameraInfo({ pixelUm, focalMm, px }, hKm).swathKm; }
  /** Largest pointing error (deg) that keeps a target aimed at the centre inside the image: atan(swath / 2h). */
  function maxPointingErrDeg(hKm, pixelUm, focalMm, px) { return Math.atan(swathKm(hKm, pixelUm, focalMm, px) / 2 / hKm) * R2D; }
  /** Pointing check: ground error, swath, share of the half swath used, inside or not. */
  function budget(hKm, errDeg, pixelUm, focalMm, px) {
    const dx = A.geolocationErrorKm(hKm, errDeg), sw = swathKm(hKm, pixelUm, focalMm, px);
    return { dxKm: dx, swathKm: sw, halfShare: dx / (sw / 2), inside: dx <= sw / 2 };
  }
  /** B-dot time constant (s): I / (k B^2), B of the dipole field at hKm and latitude latDeg. */
  function bdotTauS(hKm, latDeg, inertiaKgM2, gain) {
    const B = A.fieldT(hKm, latDeg == null ? H.latDeg : latDeg);
    return (inertiaKgM2 || H.inertiaKgM2) / ((gain || H.gain) * B * B);
  }
  /** Rotation rate (deg/s) after tS seconds of B-dot (0 when the control is off: the rate stays omega0). */
  function bdotRate(omega0, tS, tauS, on) { return on === false ? omega0 : omega0 * Math.exp(-tS / tauS); }
  /** Time (h) to divide the rotation by `ratio` (default 10) with the hypotheses of the lesson (GLAdcs.detumbleTimeS). */
  function detumbleHours(hKm, ratio, inertiaKgM2, gain, latDeg) {
    const B = A.fieldT(hKm, latDeg == null ? H.latDeg : latDeg), w0 = H.omega0DegS;
    return A.detumbleTimeS(w0, gain || H.gain, B, { inertiaKgM2: inertiaKgM2 || H.inertiaKgM2, omegaEnd: w0 / (ratio || 10) }) / 3600;
  }
  /** Same duration in orbits of hKm. */
  function detumbleOrbits(hKm, ratio, inertiaKgM2, gain, latDeg) { return detumbleHours(hKm, ratio, inertiaKgM2, gain, latDeg) * 3600 / P.period(hKm); }
  /** Field of the dipole Earth in microtesla (GLAdcs.fieldT). */
  function fieldMicroT(hKm, latDeg) { return A.fieldT(hKm, latDeg) * 1e6; }

  return { H, swathKm, maxPointingErrDeg, budget, bdotTauS, bdotRate, detumbleHours, detumbleOrbits, fieldMicroT };
});
