/* SenSpaceLab — motion helpers (GLMotion). docs/DESIGN.md §2.7, contrats §5.
 * Durations and easings mirror tokens.css. In reduced motion we REPLACE instead of cutting:
 * any move becomes a 120 ms fade (GLMotion.animate does it for you).
 *
 *   GLMotion.reduced()                          -> boolean (profile setting wins over the system)
 *   GLMotion.DUR.d4, GLMotion.EASE.enter         -> 240, 'cubic-bezier(…)'
 *   GLMotion.animate(el, keyframes, { duration: 'd4', easing: 'standard' })  -> Animation (Web Animations API)
 *   GLMotion.spring(el, 'object', from => to frames builder) -> Animation using GLSpring keyframes
 *   GLMotion.onChange(fn)                        -> called when the setting changes
 *   GLMotion.whenVisible(el, start, stop)        -> runs start() when on screen and tab visible, stop() otherwise
 */
(function (root) {
  'use strict';
  const DUR = Object.freeze({ d1: 80, d2: 120, d3: 180, d4: 240, d5: 320, enter: 600, scene: 1200 });
  const EASE = Object.freeze({ standard: 'cubic-bezier(0.2, 0, 0, 1)', enter: 'cubic-bezier(0.05, 0.7, 0.1, 1)', exit: 'cubic-bezier(0.3, 0, 0.8, 0.15)', editorial: 'cubic-bezier(0.22, 1, 0.36, 1)', linear: 'linear' });
  const html = document.documentElement;
  const reduced = () => html.dataset.motion === 'reduced';
  const listeners = new Set();
  if (root.GLProfile) root.GLProfile.on(k => { if (k === 'motion' || k === '*') listeners.forEach(fn => fn(reduced())); });

  function animate(el, keyframes, opts = {}) {
    if (!el || !el.animate) return null;
    const duration = typeof opts.duration === 'string' ? DUR[opts.duration] : (opts.duration ?? DUR.d4);
    const easing = EASE[opts.easing] || opts.easing || EASE.standard;
    if (reduced() && !opts.physical) {
      const last = keyframes[keyframes.length - 1] || {};
      const to = last.opacity !== undefined ? last.opacity : 1, from = keyframes[0] && keyframes[0].opacity !== undefined ? keyframes[0].opacity : (to > 0 ? 0 : 1);
      return el.animate([{ opacity: from }, { opacity: to }], { duration: DUR.d2, easing: EASE.standard, fill: opts.fill || 'none' });
    }
    return el.animate(keyframes, Object.assign({}, opts, { duration, easing }));
  }

  /** spring(el, preset, frame(p) -> keyframe) : keyframes sampled from GLSpring (overshoot for 'object'). */
  function spring(el, preset, frame, opts = {}) {
    if (!root.GLSpring || !el || !el.animate) return null;
    const k = root.GLSpring.keyframes(preset || 'ui', 40);
    return animate(el, k.values.map(frame), Object.assign({ duration: k.duration, easing: 'linear' }, opts));
  }

  /** Pause what moves by itself when hidden: off screen or tab in the background. */
  function whenVisible(el, start, stop) {
    let onScreen = true, running = false;
    const update = () => { const go = onScreen && !document.hidden; if (go && !running) { running = true; start(); } else if (!go && running) { running = false; stop(); } };
    let io = null;
    if ('IntersectionObserver' in root && el) { io = new IntersectionObserver(es => { onScreen = es[es.length - 1].isIntersecting; update(); }); io.observe(el); }
    document.addEventListener('visibilitychange', update);
    update();
    return () => { if (io) io.disconnect(); document.removeEventListener('visibilitychange', update); if (running) stop(); running = false; };
  }

  root.GLMotion = { DUR, EASE, reduced, animate, spring, whenVisible, onChange: fn => { listeners.add(fn); return () => listeners.delete(fn); } };
})(window);
