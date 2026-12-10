/* SenSpaceLab — LC and RLC circuits, tuning of a radio receiver (lesson C7). Pure engine, no DOM.
 * UMD: window.GLOscillant in the browser, module.exports in Node (tests/unit/cours-c.test.js).
 * Ideal components. Free LC: ω0 = 1/√(LC), f0 = 1/(2π√(LC)), T0 = 1/f0, energy ½ C U0² shared between C and L.
 * Series RLC driven at f (forced oscillations): current amplitude relative to resonance
 *   I/I0 = 1 / √(1 + Q² (f/f0 − f0/f)²), with Q = (1/R) √(L/C) = f0 / Δf and bandwidth Δf = R / (2π L).
 * Units of the helpers: L in nH, C in pF, f in MHz, R in Ω (the orders of magnitude of a UHF receiver).
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GLOscillant = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const TWO_PI = 2 * Math.PI;

  /** Resonance frequency (Hz) of L (H) and C (F). */
  function resonanceHz(L, C) { return 1 / (TWO_PI * Math.sqrt(L * C)); }
  /** Resonance frequency (MHz) of L (nH) and C (pF). */
  function resonanceMHz(LnH, CpF) { return resonanceHz(LnH * 1e-9, CpF * 1e-12) / 1e6; }
  /** Capacitance (pF) that tunes a coil of LnH on fMHz: C = 1 / (4π² f² L). */
  function tuneCapPf(fMHz, LnH) { return 1 / (TWO_PI * TWO_PI * (fMHz * 1e6) ** 2 * LnH * 1e-9) * 1e12; }
  /** Inductance (nH) that tunes a capacitor of CpF on fMHz. */
  function tuneIndNh(fMHz, CpF) { return 1 / (TWO_PI * TWO_PI * (fMHz * 1e6) ** 2 * CpF * 1e-12) * 1e9; }
  /** Proper period (ns) of L (nH) and C (pF). */
  function periodNs(LnH, CpF) { return 1e3 / resonanceMHz(LnH, CpF); }
  /** Energy (J) stored in the capacitor charged at U0 (V): ½ C U0². C in pF. */
  function energyJ(CpF, U0) { return 0.5 * CpF * 1e-12 * U0 * U0; }
  /** Quality factor of a series RLC: (1/R) √(L/C). */
  function quality(R, LnH, CpF) { return Math.sqrt(LnH * 1e-9 / (CpF * 1e-12)) / R; }
  /** Bandwidth (MHz) of a series RLC: R / (2π L). */
  function bandwidthMHz(R, LnH) { return R / (TWO_PI * LnH * 1e-9) / 1e6; }
  /** Bandwidth (MHz) from the resonance frequency and Q: f0 / Q. */
  function bandwidthFromQ(f0MHz, Q) { return f0MHz / Q; }
  /** Current amplitude at f relative to its value at resonance (0..1). */
  function response(fMHz, f0MHz, Q) { const x = fMHz / f0MHz - f0MHz / fMHz; return 1 / Math.sqrt(1 + Q * Q * x * x); }
  /** Is fMHz inside the bandwidth of a circuit tuned on f0 with quality Q? 1 or 0. */
  function inBand(fMHz, f0MHz, Q) { return response(fMHz, f0MHz, Q) >= Math.SQRT1_2 - 1e-12 ? 1 : 0; }

  /** Extra noise (dB) when the receive band follows the bit rate: N = kTB with B proportional to rb, so N grows by 10 log10(rb / rbRef). */
  function noiseRiseDb(rb, rbRef) { return 10 * Math.log10(rb / rbRef); }

  return { resonanceHz, resonanceMHz, tuneCapPf, tuneIndNh, periodNs, energyJ, quality, bandwidthMHz, bandwidthFromQ, response, inBand, noiseRiseDb };
});
