/* SenSpaceLab v7 — scene3d/states.js : named scene states "façon Rive" on GLState (lot A, agent A1). Contract §8.1 scene.state().
 *
 * A state is a set of numeric parameters that the scene blends toward in 240 ms (standard easing), interruptible:
 * a new state starts from the values currently on screen, never from the previous target. Reduced motion: jump.
 * Pure (no DOM, no THREE): window.GLScene3D.states, and module.exports for tests/unit/scene-states.test.js.
 *
 *   const c = states.controller({ machine: GLState, now: () => performance.now(), reduced: () => false })
 *   c.go('comprendre') -> true | false (unknown state) ; c.sample(t) -> params ; c.busy(t) ; c.name ; c.define(name, params)
 *
 * Parameters (0..1 unless stated):
 *   satScale   size of the satellite model next to its marker (0 = marker only)
 *   explode    exploded view of the CubeSat (sat.js)            wings     deployable panels
 *   arrows     velocity and weight arrows on the satellite       footprint visibility circle at 10° of the focus satellite
 *   shadow     Earth's shadow cylinder                           cones     station visibility caps and contact line
 *   swath      swath ribbon                                       others    opacity of the orbits that are not in focus
 *   camDist    camera distance multiplier (1 = unchanged)
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else { root.GLScene3D = root.GLScene3D || {}; root.GLScene3D.states = api; }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const BASE = Object.freeze({ satScale: 0, explode: 0, wings: 1, arrows: 0, footprint: 0, shadow: 0, cones: 0, swath: 1, others: 1, camDist: 1 });
  const PRESETS = Object.freeze({
    repos: { caption: '' },
    comprendre: { satScale: 1, arrows: 1, others: 0.35, caption: 'Il tombe sans cesse, mais va assez vite pour rater la Terre.' },
    concevoir: { satScale: 1.6, explode: 1, others: 0.25, camDist: 1.22, caption: 'Un satellite se conçoit pièce par pièce. Ouvre l’Atelier.' },
    suivre: { footprint: 1, others: 0.35, caption: 'Le pays entier tient dans un seul cercle de visibilité.' },
    contact: { cones: 1, footprint: 0.5, others: 0.35, caption: '' },
    ombre: { shadow: 1, others: 0.35, caption: '' },
    fauchee: { swath: 1, footprint: 0.4, caption: '' },
  });
  const MS = 240;
  /** cubic-bezier(0.2, 0, 0, 1) solved for x (the --ease-standard token). */
  function ease(x) {
    if (x <= 0) return 0; if (x >= 1) return 1;
    const p1x = 0.2, p1y = 0, p2x = 0, p2y = 1;
    const bx = t => 3 * (1 - t) * (1 - t) * t * p1x + 3 * (1 - t) * t * t * p2x + t * t * t;
    const by = t => 3 * (1 - t) * (1 - t) * t * p1y + 3 * (1 - t) * t * t * p2y + t * t * t;
    let lo = 0, hi = 1, t = x;
    for (let i = 0; i < 30; i++) { t = (lo + hi) / 2; if (bx(t) < x) lo = t; else hi = t; }
    return by(t);
  }
  /** Full parameter set of a state (unknown keys of the base are filled). */
  function resolve(name, custom) {
    const p = (custom && custom[name]) || PRESETS[name];
    if (!p) return null;
    const out = Object.assign({}, BASE);
    for (const k of Object.keys(BASE)) if (typeof p[k] === 'number') out[k] = p[k];
    out.caption = p.caption || '';
    return out;
  }
  function blend(a, b, k) {
    const out = {};
    for (const key of Object.keys(BASE)) out[key] = a[key] + (b[key] - a[key]) * k;
    out.caption = k < 0.5 ? a.caption : b.caption;
    return out;
  }
  function controller(o = {}) {
    const now = o.now || (() => Date.now());
    const reduced = o.reduced || (() => false);
    const custom = {};
    let from = resolve('repos'), to = from, t0 = -1e9, ms = MS, name = 'repos';
    const names = () => Object.keys(Object.assign({}, PRESETS, custom));
    let machine = null;
    function buildMachine() {
      if (!o.machine) { machine = null; return; }
      const states = {}, on = {};
      names().forEach(n => { states[n] = { meta: { ms: MS } }; on[n] = n; });
      machine = o.machine.create({ id: 'scene', initial: name, states, on, ms: MS });
    }
    buildMachine();
    function sample(t = now()) {
      if (t - t0 >= ms || reduced()) return to;
      return blend(from, to, ease((t - t0) / ms));
    }
    function go(n, opts = {}) {
      const target = resolve(n, custom);
      if (!target) return false;
      if (machine) { if (!machine.matches(n)) machine.send(n); }
      const t = now();
      from = sample(t); to = target; t0 = t; ms = opts.ms != null ? opts.ms : MS; name = n;
      return true;
    }
    return {
      go, sample,
      busy: (t = now()) => !reduced() && t - t0 < ms,
      get name() { return name; },
      get machine() { return machine; },
      names,
      define(n, params) { custom[n] = Object.assign({}, params); buildMachine(); return resolve(n, custom); },
    };
  }
  return { BASE, PRESETS, MS, ease, resolve, blend, controller };
});
