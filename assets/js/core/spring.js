/* SenSpaceLab — damped springs (pure, no DOM, deterministic). docs/DESIGN.md §2.7.
 * Classic <script> (window.GLSpring) and CommonJS (tests/unit/spring.test.js).
 *
 * Two presets only:
 *   ui     k 400, c 40, m 1 -> critically damped (zeta = 1): panels, blocks, dragged orbits. Never overshoots.
 *   object k 300, c 20, m 1 -> zeta ~ 0.58: physical objects (antenna deploying, CubeSat closing). Overshoots a little.
 * Durations are MEASURED (settleTime), never guessed: the test writes them down.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GLSpring = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const PRESETS = Object.freeze({
    ui: Object.freeze({ k: 400, c: 40, m: 1 }),
    object: Object.freeze({ k: 300, c: 20, m: 1 }),
  });
  const cfgOf = p => (typeof p === 'string' ? PRESETS[p] : p) || PRESETS.ui;

  /** damping ratio zeta = c / (2 sqrt(k m)) */
  function dampingRatio(p) { const { k, c, m = 1 } = cfgOf(p); return c / (2 * Math.sqrt(k * m)); }

  /** One semi-implicit Euler step. state = { x, v }. Returns a new state. */
  function step(state, target, p, dt) {
    const { k, c, m = 1 } = cfgOf(p);
    const a = (-k * (state.x - target) - c * state.v) / m;
    const v = state.v + a * dt;
    return { x: state.x + v * dt, v };
  }

  /** Simulate from `from` to `to`. Returns samples (every dt), max overshoot (fraction of the travel) and settle time (99 %). */
  function simulate(p, opts = {}) {
    const from = opts.from ?? 0, to = opts.to ?? 1, dt = opts.dt ?? 1 / 600, maxT = opts.maxT ?? 5, eps = opts.eps ?? 0.01;
    const span = Math.abs(to - from) || 1;
    let s = { x: from, v: opts.v0 ?? 0 }, t = 0, overshoot = 0, settled = null;
    const samples = [{ t: 0, x: from }];
    while (t < maxT) {
      s = step(s, to, p, dt); t += dt;
      samples.push({ t, x: s.x });
      const past = (s.x - to) * Math.sign(to - from);
      if (past > 0) overshoot = Math.max(overshoot, past / span);
      const inside = Math.abs(s.x - to) <= eps * span && Math.abs(s.v) <= eps * span * 10;
      if (inside && settled === null) settled = t;
      else if (!inside) settled = null;
    }
    return { samples, overshoot, settleTime: settled === null ? maxT : settled };
  }

  /** Time (s) after which the motion stays within eps of the target. */
  function settleTime(p, eps = 0.01) { return simulate(p, { eps }).settleTime; }

  /** n+1 progress values (0..1) for a Web Animations keyframe list, over settleTime. */
  function keyframes(p, n = 30) {
    const sim = simulate(p, { dt: 1 / 600 });
    const T = sim.settleTime, out = [];
    for (let i = 0; i <= n; i++) {
      const t = (T * i) / n, idx = Math.min(sim.samples.length - 1, Math.round(t * 600));
      out.push(i === n ? 1 : sim.samples[idx].x);
    }
    return { duration: Math.round(T * 1000), values: out };
  }

  return { PRESETS, dampingRatio, step, simulate, settleTime, keyframes };
});
