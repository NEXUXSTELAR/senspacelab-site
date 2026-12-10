/* SenSpaceLab — local progress (no account, nothing leaves the browser).
 * Points reward *succeeded challenges*, never time spent (lesson from Khan Academy / Duolingo).
 * Storage: localStorage 'senspacelab.v1' = { done: { 'sim:challenge': isoDate }, xp: number }
 */
(function (root) {
  'use strict';
  const KEY = 'senspacelab.v1';
  const listeners = new Set();
  function read() {
    try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && typeof s === 'object' && s.done) return s; } catch (e) { /* private mode */ }
    return { done: {}, xp: 0 };
  }
  let state = read();
  function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* ignore */ } }
  function emit(detail) { listeners.forEach(fn => fn(state, detail)); }

  const api = {
    get xp() { return state.xp; },
    isDone(sim, ch) { return Boolean(state.done[`${sim}:${ch}`]); },
    doneFor(sim) { return Object.keys(state.done).filter(k => k.startsWith(sim + ':')).map(k => k.slice(sim.length + 1)); },
    /** Mark a challenge done. Returns true when it is new (points granted). */
    complete(sim, ch, points = 10, label = '') {
      const k = `${sim}:${ch}`;
      // embedded in the home questions: tell the page around us
      if (window.parent !== window) { try { window.parent.postMessage({ gl: 'challenge', sim, ch }, '*'); } catch (e) { /* */ } }
      if (state.done[k]) return false;
      state.done[k] = new Date().toISOString();
      state.xp += points;
      save(); emit({ sim, ch, points, label });
      return true;
    },
    count() { return Object.keys(state.done).length; },
    reset() { state = { done: {}, xp: 0 }; save(); emit({ reset: true }); },
    export() { return JSON.stringify(state, null, 2); },
    on(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  };
  root.GLProgress = api;
  window.addEventListener('storage', e => { if (e.key === KEY) { state = read(); emit({ sync: true }); } });
})(window);
