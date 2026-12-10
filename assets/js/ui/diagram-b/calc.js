/* SenSpaceLab v7 — small pure helpers used by the second half of the lessons (lot H, agent H2) and by their diagrams.
 * Each one only combines functions of the tested engines (GLPhysics, GLMission): no new physics, no constant typed
 * here except unit conversions. UMD: window.GLDiagramB (+ module.exports for tests/unit/pages-apprendre.test.js). */
(function (root, factory) {
  const P = (typeof module === 'object' && module.exports) ? require('../../core/physics.js') : root.GLPhysics;
  const M = (typeof module === 'object' && module.exports) ? require('../../core/mission.js') : root.GLMission;
  const api = factory(P, M);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GLDiagramB = Object.assign(root.GLDiagramB || {}, api);
})(typeof self !== 'undefined' ? self : this, function (P, M) {
  'use strict';
  /** Quarter-wave antenna length (cm) for a frequency in MHz: λ/4 = c / (4 f). */
  function quarterWaveCm(fMHz) { return P.C.C_LIGHT * 1e5 / (fMHz * 1e6) / 4; }
  /** Wavelength (cm) for a frequency in MHz. */
  function wavelengthCm(fMHz) { return P.C.C_LIGHT * 1e5 / (fMHz * 1e6); }
  /** Minutes spent in Earth's shadow per orbit: eclipseFraction(h, β) × period(h). */
  function shadowMinutes(hKm, betaDeg = 0) { return P.eclipseFraction(hKm, betaDeg) * P.period(hKm) / 60; }
  /** Nodal drift in degrees per day (J2 only), sign included (positive = eastward, follows the Sun). */
  function nodalDriftDegPerDay(hKm, incDeg) { return M.nodalRate(hKm, incDeg) * 86400 * 180 / Math.PI; }
  /** Beta angle above which a circular orbit never enters the shadow: β* = asin(R / (R + h)), degrees. */
  function betaStarDeg(hKm) { return Math.asin(P.C.R_EARTH / (P.C.R_EARTH + hKm)) * 180 / Math.PI; }
  /** Kepler plot point for an altitude: r³ (in 10¹² km³) and T² (in h²). */
  function keplerPoint(hKm) {
    const r = P.C.R_EARTH + hKm, T = P.period(hKm) / 3600;
    return { hKm, r3: r ** 3 / 1e12, T2: T * T, Th: T };
  }
  /** Staged rocket with identical stages: each stage has exhaust speed ve (km/s) and mass ratio mr (m0/mf).
   * Δv per stage from GLPhysics.deltaV (Isp = ve / g0); total = n × per stage; overall mass ratio = mr^n. */
  function rocketDv(veKms, mr, stages = 1) {
    const isp = veKms * 1000 / P.C.G0;
    const per = P.deltaV(isp, mr, 1);
    return { perStage: per, total: per * stages, overallRatio: Math.pow(mr, stages), fuelShare: 1 - 1 / mr };
  }
  /** Passes over a list of PLACES ids (GLMission.simulatePasses on a sun-synchronous circular orbit). */
  function passesOver(hKm, ids, days = 4, minEl = 10) {
    const stations = ids.map(id => M.PLACES[id]).filter(Boolean).map(s => ({ lat: s.lat, lon: s.lon, minEl }));
    if (!stations.length) return { passes: [], passesPerDay: 0, minutesPerDay: 0, maxGapH: days * 24 };
    return M.simulatePasses({ hKm, incDeg: M.ssoInclination(hKm), stations, days });
  }
  return { quarterWaveCm, wavelengthCm, shadowMinutes, nodalDriftDegPerDay, betaStarDeg, keplerPoint, rocketDv, passesOver };
});
