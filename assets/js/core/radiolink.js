/* SenSpaceLab — geometry and Doppler of a satellite pass seen from one ground station.
 * Pure engine (no DOM). UMD: window.GLRadio in the browser, module.exports in Node.
 * Model: circular orbit of altitude h whose plane contains the station ("overhead pass"),
 * spherical Earth, Earth rotation ignored. Link budget itself stays in physics.js (linkBudget).
 * Units: km, s, deg, Hz.
 */
(function (root, factory) {
  const P = (typeof module === 'object' && module.exports) ? require('./physics.js') : root.GLPhysics;
  const api = factory(P);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GLRadio = api;
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  const D2R = Math.PI / 180, R2D = 180 / Math.PI, RE = P.C.R_EARTH;

  /** Earth central angle (deg) between the station and the sub-satellite point, for elevation el. */
  function centralAngleDeg(elDeg, hKm) {
    const e = elDeg * D2R;
    return (Math.acos(RE * Math.cos(e) / (RE + hKm)) - e) * R2D;
  }
  /** Inverse: elevation (deg) seen from the station when the central angle is lam (deg). */
  function elevationFromCentralAngle(lamDeg, hKm) {
    const l = lamDeg * D2R;
    return Math.atan2(Math.cos(l) - RE / (RE + hKm), Math.sin(l)) * R2D;
  }
  /** Satellite position in the pass plane, Earth centre at origin, station at (0, RE).
   * side = -1: satellite on the west side (rising), +1: east side (setting). */
  function satPosition(elDeg, hKm, side = -1) {
    const l = centralAngleDeg(elDeg, hKm) * D2R, r = RE + hKm;
    return { x: side * r * Math.sin(l), y: r * Math.cos(l) };
  }
  /** Range rate (km/s) of the satellite, positive when it moves away.
   * d^2 = RE^2 + r^2 - 2 RE r cos(lam) and dlam/dt = v/r  =>  dd/dt = RE v sin(lam) / d. */
  function rangeRate(elDeg, hKm, side = -1) {
    const l = centralAngleDeg(elDeg, hKm) * D2R, r = RE + hKm, v = P.circularSpeed(hKm);
    const d = P.slantRange(elDeg, hKm);
    return (side < 0 ? -1 : 1) * RE * v * Math.sin(l) / d;
  }
  /** Doppler shift (Hz) received for a carrier fHz: positive while the satellite approaches. */
  function dopplerShift(elDeg, hKm, side = -1, fHz = P.LINK.f * 1e6) {
    return P.doppler(fHz, rangeRate(elDeg, hKm, side)) - fHz;
  }
  /** Duration (s) of an overhead pass from horizon (minEl) to horizon. */
  function passDuration(hKm, minEl = 0) {
    const lam = centralAngleDeg(minEl, hKm) * D2R, r = RE + hKm;
    return 2 * lam / (P.circularSpeed(hKm) / r);
  }
  /** State of the satellite at time t (s) after rising above minEl, during an overhead pass. */
  function passState(t, hKm, minEl = 0) {
    const T = passDuration(hKm, minEl), lam0 = centralAngleDeg(minEl, hKm);
    const u = Math.min(Math.max(t / T, 0), 1);
    const lam = lam0 * (1 - 2 * u); // positive (west, rising) -> negative (east, setting)
    const side = lam > 0 ? -1 : 1;
    const el = elevationFromCentralAngle(Math.abs(lam), hKm);
    return { t, u, el, side, doppler: dopplerShift(el, hKm, side) };
  }

  return { centralAngleDeg, elevationFromCentralAngle, satPosition, rangeRate, dopplerShift, passDuration, passState };
});
