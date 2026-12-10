/* SenSpaceLab v7 — scene3d/quality.js : adaptive quality for GLScene (lot A, agent A1). Plan §9.1.
 *
 * Levels (a step is a set of settings, cheapest last):
 *   0 high   pixel ratio ≤ 1.5, Earth 128 segments, clouds, 60 i/s
 *   1        clouds off
 *   2        pixel ratio 1
 *   3 low    30 i/s (and Earth 64 segments when chosen from the start)
 *   4        too slow even so: the caller switches to the 2D fallback (fallback2d.js)
 * 'auto' starts at 0 on a capable device, at 1 on a phone (v8: no cloud layer, its 470 KiB texture is never loaded) and
 * at 3 on a small or weak one, then steps down when a frame takes more than
 * 20 ms three times within 40 frames (frames right after a pause are ignored). 'low' and 'high' are fixed.
 *
 *   const q = GLScene3D.quality.create('auto'|'low'|'high', { dpr, width, mobile, phone, memory })
 *   q.settings -> { level, pr, segments, clouds, fps } ; q.sample(dtMs) -> true when the level changed ; q.set(mode)
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else { root.GLScene3D = root.GLScene3D || {}; root.GLScene3D.quality = api; }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const SLOW_MS = 20, STRIKES = 3, WINDOW = 40;
  function weakDevice(env) {
    return !!(env.mobile && ((env.memory && env.memory <= 3) || (env.cores && env.cores <= 4))) || (env.memory && env.memory <= 2);
  }
  function settingsFor(level, env, fromStart) {
    const dpr = env.dpr || 1;
    return {
      level,
      pr: level >= 2 ? 1 : Math.min(dpr, 1.5),
      segments: level >= 3 && fromStart ? 64 : 128,
      clouds: level < 1,
      fps: level >= 3 ? 30 : 60,
      fallback: level >= 4,
    };
  }
  function create(mode = 'auto', env = {}) {
    let m = mode, level = 0, startLevel = 0, strikes = [], frames = 0, grace = 10;
    function init() {
      startLevel = level = m === 'low' ? 3 : m === 'high' ? 0 : (weakDevice(env) ? 3 : env.phone ? 1 : 0);
      strikes = []; frames = 0; grace = 10;
    }
    init();
    const api = {
      get mode() { return m; },
      get settings() { return settingsFor(level, env, startLevel >= 3); },
      set(mode2) { m = mode2; init(); return api.settings; },
      /** Feed the time between two rendered frames; resets after pauses (dt > 250 ms). */
      sample(dt) {
        if (m !== 'auto') return false;
        if (dt > 250) { grace = 10; return false; }
        if (grace > 0) { grace--; return false; }
        frames++;
        const limit = level >= 3 ? 1000 / 30 + SLOW_MS : SLOW_MS;
        if (dt > limit) strikes.push(frames);
        strikes = strikes.filter(f => frames - f < WINDOW);
        if (strikes.length >= STRIKES && level < 4) { level++; strikes = []; grace = 20; return true; }
        return false;
      },
      reset() { grace = 10; },
    };
    return api;
  }
  return { create, settingsFor, weakDevice, SLOW_MS, STRIKES };
});
