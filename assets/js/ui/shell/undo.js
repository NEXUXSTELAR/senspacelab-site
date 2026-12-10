/* SenSpaceLab — undo / redo stacks (GLUndo). docs/v7/contrats.md §4.
 * 100 levels; continuous gestures (a slider being dragged) are merged into one step when they share a `key`
 * and follow each other within 400 ms. We do, then offer to undo: never "Êtes-vous sûr ?".
 * Classic <script> (window.GLUndo) and CommonJS (tests/unit/undo via commands.test.js).
 *
 *   const h = GLUndo.create({ limit: 100, mergeMs: 400 });
 *   h.push({ label: 'Altitude 550 km', key: 'orbit.hKm', undo() {…}, redo() {…} });
 *   h.undo(); h.redo(); h.canUndo(); h.on(state => …)
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GLUndo = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  function create(opts = {}) {
    const limit = opts.limit || 100, mergeMs = opts.mergeMs ?? 400, now = opts.now || (() => Date.now());
    const past = [], future = [], listeners = new Set();
    let lastAt = 0;
    const emit = () => { const s = state(); listeners.forEach(fn => fn(s)); };
    const state = () => ({ canUndo: past.length > 0, canRedo: future.length > 0, undoLabel: past.length ? past[past.length - 1].label : '', redoLabel: future.length ? future[future.length - 1].label : '', size: past.length });
    return {
      push(entry) {
        if (!entry || typeof entry.undo !== 'function' || typeof entry.redo !== 'function') throw new Error('GLUndo: undo and redo required');
        const t = now(), top = past[past.length - 1];
        if (top && entry.key && top.key === entry.key && t - lastAt <= mergeMs) {
          top.redo = entry.redo; top.label = entry.label || top.label;   // keep the first undo: one step for the whole gesture
        } else {
          past.push({ label: entry.label || '', key: entry.key || null, undo: entry.undo, redo: entry.redo });
          if (past.length > limit) past.shift();
        }
        lastAt = t;
        future.length = 0;
        emit();
      },
      undo() { const e = past.pop(); if (!e) return false; e.undo(); future.push(e); lastAt = 0; emit(); return e.label || true; },
      redo() { const e = future.pop(); if (!e) return false; e.redo(); past.push(e); lastAt = 0; emit(); return e.label || true; },
      canUndo: () => past.length > 0,
      canRedo: () => future.length > 0,
      clear() { past.length = 0; future.length = 0; emit(); },
      size: () => past.length,
      state,
      on(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    };
  }
  return { create };
});
