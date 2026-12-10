/* SenSpaceLab — attitude determination and control sizing of the mission studio (window.GLAdcs). Pure, no DOM,
 * no random numbers. Classic <script> (needs GLPhysics loaded first) and CommonJS (tests/unit/adcs.test.js).
 *
 * Worst-case disturbance torques and sizing, as in Wertz, Everett, Puschell, "Space Mission Engineering: The New SMAD"
 * (2011), attitude chapter (same formulas in Wertz and Larson, "Space Mission Analysis and Design", 3rd ed., 1999, §11.1):
 *   gravity gradient  T_g = 3 mu / (2 r^3) |Iz - Iy| sin(2 theta)
 *   aerodynamic       T_a = 1/2 rho v^2 Cd A * arm           (rho: input, e.g. GLLifetime.density)
 *   solar pressure    T_s = (S / c) A (1 + q) cos(phi) * arm
 *   magnetic          T_m = D B, B = B0 (R / r)^3 sqrt(1 + 3 sin^2 lat_m)   (dipole field)
 *   momentum to store over one orbit  h = T (P / 4) 0.707 ; dipole of a magnetorquer to reject T: D = T / B.
 * B0 = equatorial field of the centred dipole, sqrt(g10^2 + g11^2 + h11^2) with the IGRF-13 coefficients of epoch 2020
 * (Alken et al., Earth, Planets and Space 73:49, 2021): 29 806 nT. Magnetic latitude approximated by the latitude.
 * B-dot detumbling: exponential decay omega(t) = omega0 exp(-t / tau), tau = I / (k B^2) (order of magnitude only).
 * Pointing: geolocation error on the ground h tan(e); smear v_ground t / GSD, v_ground = v R / (R + h).
 * Domain: order of magnitude for preliminary sizing (worst case, constants of a dipole Earth, circular orbit).
 */
(function (root, factory) {
  const node = typeof module === 'object' && module.exports;
  const api = factory(node ? require('./physics.js') : root.GLPhysics);
  if (node) module.exports = api;
  else root.GLAdcs = api;
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  const D2R = Math.PI / 180, R2D = 180 / Math.PI;
  const MU = P.C.MU_EARTH * 1e9;           // m3/s2
  const RE_M = P.C.R_EARTH * 1000;         // m
  const C_LIGHT = P.C.C_LIGHT * 1000;      // m/s
  // IGRF-13, epoch 2020 (nT): g10 = -29404.8, g11 = -1450.9, h11 = 4652.5 -> centred dipole field at the equator
  const B0_T = Math.sqrt(29404.8 ** 2 + 1450.9 ** 2 + 4652.5 ** 2) * 1e-9;

  const rM = hKm => (P.C.R_EARTH + hKm) * 1000;

  /** Gravity-gradient torque (N m): 3 mu / (2 r^3) |Imax - Imin| sin(2 theta). Inertias in kg m2. */
  function gravityGradientTorque(hKm, Imax, Imin, thetaDeg) {
    return 3 * MU / (2 * Math.pow(rM(hKm), 3)) * Math.abs(Imax - Imin) * Math.abs(Math.sin(2 * thetaDeg * D2R));
  }
  /** Aerodynamic torque (N m): 1/2 rho v^2 Cd A * arm (rho kg/m3, v km/s, A m2, arm m between centre of pressure and of mass). */
  function aeroTorque(rho, vKms, Cd, A, armM) { const v = vKms * 1000; return 0.5 * rho * v * v * Cd * A * armM; }
  /** Solar radiation pressure torque (N m): (S / c) A (1 + q) cos(phi) * arm. q reflectance 0..1, phi incidence angle. */
  function solarTorque(A, q, phiDeg, armM, solarWm2) {
    const S = solarWm2 == null ? P.C.SOLAR_CONSTANT : solarWm2;
    return Math.max(0, S / C_LIGHT * A * (1 + q) * Math.cos(phiDeg * D2R) * armM);
  }
  /** Dipole field (T) at altitude hKm and (magnetic) latitude latDeg. */
  function fieldT(hKm, latDeg) {
    const s = Math.sin((latDeg || 0) * D2R);
    return B0_T * Math.pow(RE_M / rM(hKm), 3) * Math.sqrt(1 + 3 * s * s);
  }
  /** Magnetic torque (N m) of a residual dipole D (A m2): D B. */
  function magneticTorque(dipoleAm2, hKm, latDeg) { return dipoleAm2 * fieldT(hKm, latDeg); }
  /** Momentum (N m s) a wheel must store to absorb a cyclic torque T over one orbit: T (P / 4) 0.707. */
  function wheelMomentum(T, periodS) { return T * periodS / 4 * 0.707; }
  /** Magnetorquer dipole (A m2) to counter a torque T in a field B: T / B. */
  function dipoleFor(T, BT) { return T / BT; }

  /** B-dot detumbling time (s), order of magnitude: tau = I / (k B^2), t = tau ln(omega0 / omegaEnd).
   * omega0, omegaEnd in deg/s (same unit), k gain (A m2 s / T), B field (T), opts.inertiaKgM2 required.
   * Without omegaEnd: time to divide the rate by 10. */
  function detumbleTimeS(omega0, k, B, opts) {
    const o = opts || {};
    if (!(o.inertiaKgM2 > 0)) throw new Error('GLAdcs.detumbleTimeS: inertiaKgM2 est nécessaire');
    const tau = o.inertiaKgM2 / (k * B * B);
    const end = o.omegaEnd > 0 ? o.omegaEnd : omega0 / 10;
    return Math.max(0, tau * Math.log(omega0 / end));
  }

  /** Geolocation error on the ground (km) for a pointing error errDeg seen from hKm: h tan(e). */
  function geolocationErrorKm(hKm, errDeg) { return hKm * Math.tan(errDeg * D2R); }
  /** Pointing accuracy (deg) needed to keep the ground error under maxErrKm: atan(err / h). */
  function requiredPointingDeg(hKm, maxErrKm) { return Math.atan(maxErrKm / hKm) * R2D; }
  /** Ground speed of the sub-satellite point (km/s): v R / (R + h). */
  function groundSpeedKms(hKm) { return P.circularSpeed(hKm) * P.C.R_EARTH / (P.C.R_EARTH + hKm); }
  /** Image smear in pixels during an exposure: v_ground t / GSD. */
  function smearPx(hKm, exposureMs, gsdM) { return groundSpeedKms(hKm) * 1000 * exposureMs / 1000 / gsdM; }

  /**
   * Disturbance summary and sizing for a satellite. s: { hKm, latDeg?, Imax, Imin, thetaDeg, rho, Cd, A, armM, q, phiDeg,
   * residualDipoleAm2 }. Returns each torque, their sum (worst case, all aligned), the momentum per orbit and the dipole
   * that rejects it at the equator (weakest field).
   */
  function disturbances(s) {
    const g = gravityGradientTorque(s.hKm, s.Imax || 0, s.Imin || 0, s.thetaDeg == null ? 45 : s.thetaDeg);
    const a = s.rho ? aeroTorque(s.rho, P.circularSpeed(s.hKm), s.Cd || 0, s.A || 0, s.armM || 0) : 0;
    const so = solarTorque(s.A || 0, s.q || 0, s.phiDeg || 0, s.armM || 0);
    const m = magneticTorque(s.residualDipoleAm2 || 0, s.hKm, s.latDeg || 0);
    const total = g + a + so + m, periodS = P.period(s.hKm), B = fieldT(s.hKm, 0);
    return { gravityGradient: g, aero: a, solar: so, magnetic: m, total, periodS, wheelMomentumNms: wheelMomentum(total, periodS), fieldT: B, dipoleAm2: dipoleFor(total, B) };
  }
  /** Pointing check: { status, geolocKm, smearPx } for a pointing error, exposure and GSD against limits. */
  function pointingCheck({ hKm, errDeg, maxGeolocKm, exposureMs, gsdM, maxSmearPx }) {
    const geo = geolocationErrorKm(hKm, errDeg);
    const sm = exposureMs != null && gsdM ? smearPx(hKm, exposureMs, gsdM) : null;
    const okGeo = maxGeolocKm == null || geo <= maxGeolocKm, okSm = sm == null || maxSmearPx == null || sm <= maxSmearPx;
    return { status: okGeo && okSm ? 'ok' : 'ko', geolocKm: geo, smearPx: sm };
  }

  return { B0_T, gravityGradientTorque, aeroTorque, solarTorque, fieldT, magneticTorque, wheelMomentum, dipoleFor, detumbleTimeS,
    geolocationErrorKm, requiredPointingDeg, groundSpeedKms, smearPx, disturbances, pointingCheck };
});
