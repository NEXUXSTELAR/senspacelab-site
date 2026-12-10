/* SenSpaceLab — photoelectric effect and solar cell (lesson C6). Pure engine, no DOM.
 * UMD: window.GLPhoton in the browser, module.exports in Node (tests/unit/cours-c.test.js).
 * Constants: SI 2019 exact values (CODATA 2022, NIST): h = 6.626 070 15e-34 J s, e = 1.602 176 634e-19 C,
 * c = 299 792 458 m/s. Solar constant of physics.js (Kopp & Lean 2011) ; cell area and efficiency of mission.js
 * (AZUR SPACE 3G30-Advanced datasheet). Silicon band gap at 300 K: 1.12 eV (Ioffe NSM archive).
 *   E = h c / λ ; threshold λ0 = h c / W0 ; Ec,max = E − W0 (no emission when E < W0) ; U0 = Ec,max / e.
 *   Electrical power of n cells tilted by θ from the Sun line: P = n × S × E_sun × η × cos θ (0 when cos θ < 0).
 */
(function (root, factory) {
  const node = typeof module === 'object' && module.exports;
  const P = node ? require('./physics.js') : root.GLPhysics;
  const M = node ? require('./mission.js') : root.GLMission;
  const api = factory(P, M);
  if (node) module.exports = api;
  else root.GLPhoton = api;
})(typeof self !== 'undefined' ? self : this, function (P, M) {
  'use strict';
  const H = 6.62607015e-34, E = 1.602176634e-19, C = 299792458;
  const SI_GAP_EV = 1.12;                       // silicon at 300 K (Ioffe NSM archive)
  const D2R = Math.PI / 180;

  /** Photon energy (eV) for a wavelength in nm. */
  function photonEnergyEv(lambdaNm) { return H * C / (lambdaNm * 1e-9) / E; }
  /** Photon energy (J) for a wavelength in nm. */
  function photonEnergyJ(lambdaNm) { return H * C / (lambdaNm * 1e-9); }
  /** Threshold wavelength (nm) of a work function (or band gap) in eV. */
  function thresholdNm(w0Ev) { return H * C / (w0Ev * E) * 1e9; }
  /** Largest kinetic energy (eV) of an ejected electron; 0 when the photon is below the threshold. */
  function kineticMaxEv(lambdaNm, w0Ev) { return Math.max(0, photonEnergyEv(lambdaNm) - w0Ev); }
  /** Stopping voltage (V) = Ec,max / e. */
  function stoppingVoltage(lambdaNm, w0Ev) { return kineticMaxEv(lambdaNm, w0Ev); }
  /** Does a photon of this wavelength free an electron (1) or not (0)? */
  function emits(lambdaNm, w0Ev) { return photonEnergyEv(lambdaNm) >= w0Ev ? 1 : 0; }
  /** Photons per second (count) carried by a light power in W at one wavelength in nm. */
  function photonsPerSecond(powerW, lambdaNm) { return powerW / photonEnergyJ(lambdaNm); }

  /** The cell of the site (mission.js) and the light above the atmosphere: { areaCm2, areaM2, efficiency, effPct, solar, siGap }. */
  function cell() {
    return { areaCm2: M.CELL.areaM2 * 1e4, areaM2: M.CELL.areaM2, efficiency: M.CELL.efficiency, effPct: M.CELL.efficiency * 100, solar: P.C.SOLAR_CONSTANT, siGap: SI_GAP_EV };
  }
  /** cos θ, never negative (light from behind gives nothing). */
  function tiltFactor(angleDeg) { return Math.max(0, Math.cos(angleDeg * D2R)); }
  /** Light power (W) falling on n cells tilted by angleDeg, above the atmosphere. */
  function cellLightW(n, angleDeg = 0) { return n * M.CELL.areaM2 * P.C.SOLAR_CONSTANT * tiltFactor(angleDeg); }
  /** Electrical power (W) of n cells tilted by angleDeg: light power × efficiency. */
  function cellPowerW(n, angleDeg = 0) { return cellLightW(n, angleDeg) * M.CELL.efficiency; }

  return { H, E, C, SI_GAP_EV, photonEnergyEv, photonEnergyJ, thresholdNm, kineticMaxEv, stoppingVoltage, emits, photonsPerSecond, cell, tiltFactor, cellLightW, cellPowerW };
});
