/* SenSpaceLab — tiny state machines "façon Rive" (pure, no DOM). docs/v7/contrats.md §5.
 * Classic <script> (window.GLState) and CommonJS (tests/unit/statechart.test.js).
 *
 *   const m = GLState.create({
 *     id: 'home-scene', initial: 'repos', context: {},
 *     states: {
 *       repos:      { on: { HOVER_LEARN: 'comprendre', HOVER_DESIGN: 'concevoir' } },
 *       comprendre: { on: { LEAVE: 'repos' }, enter(ctx, ev) {}, exit(ctx, ev) {}, meta: { ms: 240 } },
 *       concevoir:  { on: { LEAVE: 'repos', OPEN: { target: 'eclate', guard: (ctx, ev) => ev.ok, action: (ctx, ev) => {} } } },
 *     },
 *   });
 *   m.send('HOVER_LEARN'); m.state === 'comprendre'; m.on(fn) -> fn({ from, to, event, payload, ms })
 * Rules: unknown events are ignored (return false); a transition runs exit(from) -> action -> enter(to);
 * '*' in `on` of the machine catches an event from every state; send() during a transition is queued.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GLState = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  function create(def) {
    if (!def || !def.states || !def.states[def.initial]) throw new Error('GLState: initial state missing');
    for (const [name, s] of Object.entries(def.states)) {
      for (const [ev, t] of Object.entries(s.on || {})) {
        const target = typeof t === 'string' ? t : t && t.target;
        if (!def.states[target]) throw new Error(`GLState ${def.id || ''}: ${name} --${ev}--> unknown state ${target}`);
      }
    }
    const listeners = new Set();
    const ctx = def.context || {};
    let state = def.initial, busy = false;
    const queue = [];
    const history = [];
    const resolve = (from, event) => {
      const own = (def.states[from].on || {})[event];
      const any = (def.on || {})[event];
      return own !== undefined ? own : any;
    };
    function transition(event, payload) {
      const t = resolve(state, event);
      if (t === undefined) return false;
      const spec = typeof t === 'string' ? { target: t } : t;
      if (spec.guard && !spec.guard(ctx, payload)) return false;
      const from = state, to = spec.target;
      const fromDef = def.states[from], toDef = def.states[to];
      if (from !== to && fromDef.exit) fromDef.exit(ctx, payload);
      if (spec.action) spec.action(ctx, payload);
      state = to;
      if (from !== to && toDef.enter) toDef.enter(ctx, payload);
      const change = { from, to, event, payload, ms: (toDef.meta && toDef.meta.ms) || def.ms || 240 };
      history.push(change); if (history.length > 50) history.shift();
      listeners.forEach(fn => fn(change));
      return true;
    }
    const m = {
      get state() { return state; },
      get context() { return ctx; },
      get history() { return history.slice(); },
      matches: name => state === name,
      can: event => { const t = resolve(state, event); if (t === undefined) return false; const s = typeof t === 'string' ? { target: t } : t; return !s.guard || !!s.guard(ctx, undefined); },
      send(event, payload) {
        if (busy) { queue.push([event, payload]); return true; }
        busy = true;
        let ok;
        try { ok = transition(event, payload); while (queue.length) transition(...queue.shift()); } finally { busy = false; }
        return ok;
      },
      on(fn) { listeners.add(fn); return () => listeners.delete(fn); },
      reset() { state = def.initial; queue.length = 0; },
    };
    return m;
  }
  return { create };
});
