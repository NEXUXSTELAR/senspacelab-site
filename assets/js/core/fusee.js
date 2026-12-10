/* SenSpaceLab — pure engine for the "Construis ta fusée" simulation (Tsiolkovsky + staging).
 * Builds on GLPhysics (deltaV, stagedDeltaV, deltaVToLEO). No DOM.
 * UMD: window.GLFusee in the browser, module.exports in Node. Tests: tests/unit/fusee.test.js
 *
 * Model hypotheses (stated on the page, not facts about a real launcher):
 *  - every stage carries STRUCT kg of tanks + engines per kg of propellant (dry = STRUCT * prop);
 *  - payload PAYLOAD kg; target: circular orbit at H_TARGET km, budget = GLPhysics.deltaVToLEO(H_TARGET);
 *  - the propellant is split between stages in the proportion that gives the largest total delta-v.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./physics.js'));
  else root.GLFusee = factory(root.GLPhysics);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  const STRUCT = 1 / 9;     // dry mass per kg of propellant (structure = 10 % of a loaded stage)
  const PAYLOAD = 1000;     // kg
  const H_TARGET = 500;     // km

  /** Exhaust speed (km/s) -> specific impulse (s). */
  const ispFromVe = ve => ve * 1000 / P.C.G0;

  function stagesFrom(fracs, totalProp, ve, struct) {
    const isp = ispFromVe(ve);
    return fracs.map(f => ({ isp, prop: f * totalProp, dry: f * totalProp * struct }));
  }

  /** Best split of totalProp (kg) over n stages (1..3) of exhaust speed ve (km/s). Grid search, 0.5 % steps. */
  function design(totalProp, n, ve, opts = {}) {
    const struct = opts.struct == null ? STRUCT : opts.struct, payload = opts.payload == null ? PAYLOAD : opts.payload;
    const evalF = fr => P.stagedDeltaV(stagesFrom(fr, totalProp, ve, struct), payload);
    let best = null;
    const consider = fr => { const r = evalF(fr); if (!best || r.total > best.dv.total) best = { fracs: fr, dv: r }; };
    if (n <= 1) consider([1]);
    else if (n === 2) for (let a = 0.5; a <= 0.995; a += 0.005) consider([a, 1 - a]);
    else for (let a = 0.4; a <= 0.98; a += 0.005) for (let b = 0.01; a + b < 0.995; b += 0.005) consider([a, b, 1 - a - b]);
    const stages = stagesFrom(best.fracs, totalProp, ve, struct);
    const liftoff = stages.reduce((s, st) => s + st.prop + st.dry, 0) + payload;
    return { n: Math.max(1, Math.min(3, n)), ve, totalProp, payload, struct, fracs: best.fracs, stages, dv: best.dv.total, perStage: best.dv.per, liftoff };
  }

  /** Delta-v needed for the target orbit (orbital speed + losses), km/s. */
  function need(hKm = H_TARGET) { return P.deltaVToLEO(hKm); }

  /** Full verdict for a rocket. */
  function launch(totalProp, n, ve, opts = {}) {
    const d = design(totalProp, n, ve, opts), req = need(opts.h);
    return Object.assign(d, { need: req, ok: d.dv >= req, missing: Math.max(0, req - d.dv) });
  }

  /** Upper limit of a single stage when the propellant grows without bound: ve ln(1 + 1/struct). */
  function singleStageLimit(ve, struct = STRUCT) { return ve * Math.log(1 + 1 / struct); }

  /** Smallest total propellant (kg) that reaches orbit, or null if impossible below maxProp. Bisection. */
  function minPropForOrbit(n, ve, opts = {}) {
    const maxProp = opts.maxProp || 2e6;
    if (!launch(maxProp, n, ve, opts).ok) return null;
    let lo = 0, hi = maxProp;
    for (let k = 0; k < 40; k++) { const m = (lo + hi) / 2; if (launch(m, n, ve, opts).ok) hi = m; else lo = m; }
    return hi;
  }

  /** Burn timeline (ideal, no losses) sampled on a normalised clock: each stage burns for a time proportional
   * to its propellant (same mass flow for every stage). Returns [{ u, stage, v, mass }] with u in [0, 1]. */
  function burnProfile(d, samples = 200) {
    const out = [], total = d.stages.reduce((s, st) => s + st.prop, 0);
    let vAcc = 0, u0 = 0;
    for (let i = 0; i < d.stages.length; i++) {
      const st = d.stages[i];
      const above = d.stages.slice(i + 1).reduce((s, x) => s + x.prop + x.dry, 0) + d.payload;
      const m0 = above + st.prop + st.dry, du = st.prop / total, ve = st.isp * P.C.G0 / 1000;
      const nS = Math.max(2, Math.round(samples * du));
      for (let k = 0; k <= nS; k++) {
        const burnt = st.prop * k / nS, m = m0 - burnt;
        out.push({ u: u0 + du * k / nS, stage: i, v: vAcc + ve * Math.log(m0 / m), mass: m });
      }
      vAcc += ve * Math.log(m0 / (m0 - st.prop)); u0 += du;
    }
    return out;
  }

  /** Logarithmic propellant slider: u in [0, 1] -> PROP_MIN .. PROP_MAX kg. */
  const PROP_MIN = 5000, PROP_MAX = 300000;
  function propFromSlider(u) { return PROP_MIN * (PROP_MAX / PROP_MIN) ** Math.min(1, Math.max(0, u)); }
  function sliderFromProp(m) { return Math.log(m / PROP_MIN) / Math.log(PROP_MAX / PROP_MIN); }

  return { STRUCT, PAYLOAD, H_TARGET, PROP_MIN, PROP_MAX, propFromSlider, sliderFromProp, ispFromVe, design, need, launch, singleStageLimit, minPropForOrbit, burnProfile };
});
