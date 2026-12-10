/* SenSpaceLab — pure engine for the "Soleil et batterie" simulation (power budget along an orbit).
 * Builds on GLPhysics (period, eclipseFraction, energyBalance). No DOM.
 * UMD: window.GLEnergie in the browser, module.exports in Node. Tests: tests/unit/energie.test.js
 *
 * Model hypotheses (stated on the page as simulation settings, not measurements of a real satellite):
 *  - circular orbit, beta angle 0 (the Sun lies in the orbit plane: longest possible shadow);
 *  - panels give peak * COSINE_FACTOR in sunlight (same average orientation factor as GLPhysics.energyBalance), 0 in shadow;
 *  - constant consumption; battery of CAPACITY_WH, starts at SOC0, clamped to [0, 1].
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./physics.js'));
  else root.GLEnergie = factory(root.GLPhysics);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  const COSINE_FACTOR = 0.64;   // average panel orientation factor (default of GLPhysics.energyBalance)
  const BASE_W = 1;             // on-board computer + sensors, W
  const RADIO_W = 2;            // extra power of a radio that transmits all the time, W
  const CAPACITY_WH = 10;       // battery, Wh
  const SOC0 = 1;               // battery full at the start
  const SAFE_SOC = 0.3;         // safety threshold of the simulation

  /** Is the satellite in the Earth's shadow at orbital phase p (0..1)? The orbit starts under the Sun (noon),
   * the shadow is centred on p = 0.5 and lasts eclipseFraction of the period. */
  function inShadow(p, f) { const x = ((p % 1) + 1) % 1; return Math.abs(x - 0.5) < f / 2; }

  /** Battery timeline. opts: { h, panelW, loadW, durationS = 86400, dt = 20, capacityWh, soc0, beta } */
  function simulate(opts) {
    const h = opts.h, panelW = opts.panelW, loadW = opts.loadW;
    const dur = opts.durationS || 86400, dt = opts.dt || 20, cap = opts.capacityWh || CAPACITY_WH;
    const T = P.period(h), f = P.eclipseFraction(h, opts.beta || 0);
    let e = (opts.soc0 == null ? SOC0 : opts.soc0) * cap, minSoc = e / cap, tEmpty = null;
    const samples = [{ t: 0, sun: !inShadow(0, f), soc: e / cap }];
    for (let t = dt; t <= dur + 1e-9; t += dt) {
      const sun = !inShadow((t - dt / 2) / T, f);
      const pIn = sun ? panelW * COSINE_FACTOR : 0;
      e += (pIn - loadW) * dt / 3600;
      if (e <= 0 && tEmpty === null) tEmpty = t;
      e = Math.min(cap, Math.max(0, e));
      const soc = e / cap; if (soc < minSoc) minSoc = soc;
      samples.push({ t, sun, soc });
    }
    return { T, f, eclipseS: f * T, samples, minSoc, endSoc: e / cap, tEmpty, orbit: P.energyBalance(h, panelW, loadW, opts.beta || 0, COSINE_FACTOR) };
  }

  /** Smallest panel peak power (W) keeping the battery >= SAFE_SOC for the whole duration (bisection). */
  function minPanelPower(h, loadW, opts = {}) {
    const ok = w => simulate(Object.assign({ h, panelW: w, loadW }, opts)).minSoc >= (opts.safe == null ? SAFE_SOC : opts.safe);
    let lo = 0, hi = 100; if (!ok(hi)) return null;
    for (let k = 0; k < 40; k++) { const m = (lo + hi) / 2; if (ok(m)) hi = m; else lo = m; }
    return hi;
  }

  /** Energy (Wh) drawn from the battery during one shadow crossing. */
  function eclipseDrawWh(h, loadW) { return loadW * P.period(h) * P.eclipseFraction(h) / 3600; }

  /** Verdict of a run: sustainable when the battery does not lose energy over an orbit and never drops under SAFE_SOC. */
  function verdict(run) { return { ok: run.orbit.netWh >= 0 && run.minSoc >= SAFE_SOC, balanced: run.orbit.netWh >= 0, safe: run.minSoc >= SAFE_SOC }; }

  /** Lowest altitude (km, between 200 and 2000) where panelW balances loadW over an orbit, or null. */
  function minAltitudeFor(panelW, loadW, beta = 0) {
    const ok = h => P.energyBalance(h, panelW, loadW, beta, COSINE_FACTOR).netWh >= 0;
    if (ok(200)) return 200; if (!ok(2000)) return null;
    let lo = 200, hi = 2000;
    for (let k = 0; k < 40; k++) { const m = (lo + hi) / 2; if (ok(m)) hi = m; else lo = m; }
    return hi;
  }

  return { COSINE_FACTOR, verdict, minAltitudeFor, BASE_W, RADIO_W, CAPACITY_WH, SOC0, SAFE_SOC, inShadow, simulate, minPanelPower, eclipseDrawWh };
});
