/* SenSpaceLab — energy of a satellite on a circular orbit and change of orbit (lesson C3). Pure engine, no DOM.
 * UMD: window.GLOrbitEnergy in the browser, module.exports in Node (tests/unit/cours-c.test.js).
 * Constants: GM and equatorial radius of physics.js (WGS-84). Point masses, circular orbits, no drag, impulsive burns.
 *   Specific energies in MJ/kg: GM in km³/s² divided by r in km gives km²/s² = 10⁶ J/kg.
 *   Em = Ec + Ep = −GMm/(2r) ; Ec = GMm/(2r) = −Em ; Ep = −GMm/r = 2 Em (origin of Ep at infinity).
 *   Hohmann transfer between two circular coplanar orbits: ellipse of semi-major axis a = (r1 + r2)/2 ;
 *   vis-viva v² = GM (2/r − 1/a) ; Δv1 = v_p − v1, Δv2 = v2 − v_a ; transfer time = half the ellipse period.
 */
(function (root, factory) {
  const P = (typeof module === 'object' && module.exports) ? require('./physics.js') : root.GLPhysics;
  const api = factory(P);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GLOrbitEnergy = api;
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  const MU = P.C.MU_EARTH, RE = P.C.R_EARTH;
  const r = hKm => RE + hKm;

  /** Mechanical energy per kilogram (MJ/kg) on a circular orbit at hKm: −GM/(2r). */
  function specificEnergy(hKm) { return -MU / (2 * r(hKm)); }
  /** Kinetic energy per kilogram (MJ/kg): GM/(2r) = v²/2. */
  function specificKinetic(hKm) { return MU / (2 * r(hKm)); }
  /** Potential energy per kilogram (MJ/kg), zero at infinity: −GM/r. */
  function specificPotential(hKm) { return -MU / r(hKm); }
  /** Mechanical energy (J) of a satellite of mKg at hKm. */
  function energy(hKm, mKg) { return specificEnergy(hKm) * 1e6 * mKg; }
  /** Work (J) the engines must give to move mKg from a circular orbit at h1 to one at h2 (negative going down). */
  function workToRaise(h1, h2, mKg) { return energy(h2, mKg) - energy(h1, mKg); }
  /** Energy (MJ/kg) to escape from a circular orbit at hKm: 0 − Em. */
  function escapeEnergy(hKm) { return -specificEnergy(hKm); }

  /** Hohmann transfer from h1 to h2 (km): { aKm, dv1, dv2, dv (km/s), tS (s), v1, v2, vp, va }. */
  function hohmann(h1, h2) {
    const r1 = r(h1), r2 = r(h2), a = (r1 + r2) / 2;
    const v1 = Math.sqrt(MU / r1), v2 = Math.sqrt(MU / r2);
    const vp = Math.sqrt(MU * (2 / r1 - 1 / a)), va = Math.sqrt(MU * (2 / r2 - 1 / a));
    const dv1 = Math.abs(vp - v1), dv2 = Math.abs(v2 - va);
    return { aKm: a, v1, v2, vp, va, dv1, dv2, dv: dv1 + dv2, tS: Math.PI * Math.sqrt(a ** 3 / MU) };
  }
  /** Total Δv (km/s) of a Hohmann transfer between two altitudes. */
  function hohmannDv(h1, h2) { return hohmann(h1, h2).dv; }
  /** Duration (h) of a Hohmann transfer between two altitudes. */
  function hohmannHours(h1, h2) { return hohmann(h1, h2).tS / 3600; }

  return { specificEnergy, specificKinetic, specificPotential, energy, workToRaise, escapeEnergy, hohmann, hohmannDv, hohmannHours };
});
