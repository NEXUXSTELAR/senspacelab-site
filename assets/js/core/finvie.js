/* SenSpaceLab — end of life of a satellite without propulsion: years left in orbit and debris rules (GLFinVie, E8).
 * Pure, no DOM. Classic <script> (window.GLFinVie, needs window.GLLifetime) and CommonJS (tests/unit/cours-e2.test.js).
 *
 * Decay: GLLifetime.decay (SWS formulas, B anchored on the public TLEs of GaindéSat-1A, re-entry at 180 km), with a
 * constant solar flux F10.7 and a 6 h step (lifetimes differ by less than 1 % from the 1 h step, tested).
 * Domain of the density law: 180-500 km. Above 500 km the result is an extrapolation: extrapolated() says it.
 * Rules (sources opened on 7/12/2026):
 *   - 25 years after the end of the mission: ISO 24113 « maximum of 25 years » in the LEO protected region, derived
 *     from the IADC guidelines (H. Stokes, ESA Space Debris Conference 2017; source id iso-24113-stokes);
 *   - 5 years: FCC rule for LEO space stations (Federal Register 89 FR 65217, 9/8/2024; source id fcc-5ans) and new
 *     ESA missions (« reduced from 25 years to just five », ESA; source id esa-zero-debris).
 * Units: km, years (365.25 days), F10.7 in solar flux units.
 */
(function (root, factory) {
  const L = (typeof module === 'object' && module.exports) ? require('./lifetime.js') : root.GLLifetime;
  const api = factory(L);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GLFinVie = api;
})(typeof self !== 'undefined' ? self : this, function (L) {
  'use strict';
  const YEAR = 365.25;
  const MAX_YEARS = 100;           // integration stops there: a longer life is returned as 100 (and said « plus de 100 ans »)
  const DT = 21600;                // s
  const RULES = Object.freeze({
    iso: { years: 25, label: 'ISO 24113, issue des lignes directrices de l’IADC', src: 'iso-24113-stokes' },
    fcc: { years: 5, label: 'FCC (États-Unis) et nouvelles missions de l’ESA', src: 'fcc-5ans' },
  });
  const f107Of = s => (typeof s === 'number' ? s : (L.SCENARIOS[s] || L.SCENARIOS.moyen).f107);

  /** Years allowed after the mission by a rule ('iso' 25, 'fcc' 5), from its source. */
  function ruleYears(id) { return (RULES[id] || RULES.iso).years; }
  /** Years from h0Km to re-entry (capped at MAX_YEARS), constant F10.7 (number or scenario id), B in m²/kg. */
  function lifetimeYears(h0Km, solar = 'moyen', B = L.DEFAULT_B) {
    const r = L.decay({ h0Km, B, solar: { f107: f107Of(solar), ap: 15 }, dtS: DT, maxDays: MAX_YEARS * YEAR });
    return r.reentryDay == null ? MAX_YEARS : r.reentryDay / YEAR;
  }
  /** Altitude curve for drawings: [{ years, hKm }], one point every `stepDays`. */
  function curve(h0Km, solar = 'moyen', maxYears = 30, stepDays = 30, B = L.DEFAULT_B) {
    const r = L.decay({ h0Km, B, solar: { f107: f107Of(solar), ap: 15 }, dtS: DT, maxDays: maxYears * YEAR });
    return r.series.filter((p, i) => i % stepDays === 0 || i === r.series.length - 1).map(p => ({ years: p.day / YEAR, hKm: p.hKm }));
  }
  /** Years left in orbit after a mission of missionYears (the orbit decays during the mission too). */
  function yearsAfterMission(h0Km, missionYears, solar = 'moyen', B) { return Math.max(0, lifetimeYears(h0Km, solar, B) - missionYears); }
  /** 1 if the satellite re-enters within `years` after its mission, else 0. */
  function complies(h0Km, missionYears, years, solar = 'moyen', B) { return yearsAfterMission(h0Km, missionYears, solar, B) <= years ? 1 : 0; }
  /** Highest initial altitude (km, within 1 km) whose lifetime stays under `years` (bisection on 200-900 km). */
  function maxAltitude(years, solar = 'moyen', B) {
    let lo = 200, hi = 900;
    if (lifetimeYears(lo, solar, B) > years) return NaN;
    while (hi - lo > 1) { const m = (lo + hi) / 2; if (lifetimeYears(m, solar, B) <= years) lo = m; else hi = m; }
    return lo;
  }
  /** Kilometres above the domain of the density law (0 inside 180-500 km). */
  function extrapolated(h0Km) { return Math.max(0, h0Km - L.DOMAIN.maxKm); }

  return { YEAR, MAX_YEARS, RULES, ruleYears, lifetimeYears, curve, yearsAfterMission, complies, maxAltitude, extrapolated };
});
