/* SenSpaceLab v7 — scene3d/camera.js : camera rig for GLScene (lot A, agent A1). Contract §8.1 flyTo, pointer orbit.
 * Pure math (no THREE): the 3D backend and fallback2d.js read the same rig, so both show the same view.
 *
 * The camera sits on a sphere around the Earth centre, in the Earth-fixed frame: { lat, lon, dist } (dist in Earth
 * radii from the centre), plus a screen shift { shiftX, shiftY } (fraction of the frame, "décentrage") used to place the
 * Earth off-centre without moving the orbit point. Earth-fixed, so Senegal stays put while the Sun, the stars and the
 * orbit planes turn: the physical day is what moves.
 *
 *   const cam = GLScene3D.camera.create({ lat, lon, dist, min, max })
 *   cam.flyTo({ lat, lon, dist }, { ms, reduced }) -> Promise<{ done: boolean }>  (interrupted: done false)
 *   cam.follow(fn -> { lat, lon, dist } | null)     keeps flying along with a moving target (a satellite)
 *   cam.drag(dxPx, dyPx, heightPx) ; cam.release(vx, vy) ; cam.zoom(factor) ; cam.stop()
 *   cam.step(t, dt) -> true while it moves ; cam.position() -> [x, y, z] in three axes ; cam.view
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else { root.GLScene3D = root.GLScene3D || {}; root.GLScene3D.camera = api; }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const D2R = Math.PI / 180, R2D = 180 / Math.PI;
  const wrap = l => ((l + 540) % 360) - 180;
  const unit = (lat, lon) => [Math.cos(lat * D2R) * Math.cos(lon * D2R), Math.sin(lat * D2R), -Math.cos(lat * D2R) * Math.sin(lon * D2R)];
  const toLL = v => ({ lat: Math.asin(Math.max(-1, Math.min(1, v[1]))) * R2D, lon: Math.atan2(-v[2], v[0]) * R2D });
  function slerp(a, b, k) {
    const d = Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])), w = Math.acos(d);
    if (w < 1e-6) return b.slice();
    const s = Math.sin(w), ka = Math.sin((1 - k) * w) / s, kb = Math.sin(k * w) / s;
    return [a[0] * ka + b[0] * kb, a[1] * ka + b[1] * kb, a[2] * ka + b[2] * kb];
  }
  /** cubic-bezier(0.2, 0, 0, 1)-like smooth in-out for camera flights (ease-in-out quint, gentler start). */
  const flightEase = k => (k < 0.5 ? 16 * k ** 5 : 1 - Math.pow(-2 * k + 2, 5) / 2) * 0.55 + (k < 0.5 ? 4 * k ** 3 : 1 - Math.pow(-2 * k + 2, 3) / 2) * 0.45;

  function create(o = {}) {
    const view = { lat: o.lat != null ? o.lat : 14, lon: o.lon != null ? o.lon : -15, dist: o.dist || 3.2, shiftX: o.shiftX || 0, shiftY: o.shiftY || 0 };
    const lim = { min: o.min || 1.12, max: o.max || 12 };
    let tween = null, inertia = null, followFn = null, distMul = 1;
    function finish(done) { if (tween) { const r = tween.resolve; tween = null; r({ done }); } }
    function stop() { finish(false); inertia = null; followFn = null; }
    function flyTo(to, opts = {}) {
      finish(false); inertia = null;
      if (!opts.keepFollow) followFn = null;
      const target = { lat: to.lat != null ? to.lat : view.lat, lon: to.lon != null ? to.lon : view.lon, dist: to.dist != null ? Math.max(lim.min, Math.min(lim.max, to.dist)) : view.dist, shiftX: to.shiftX != null ? to.shiftX : view.shiftX, shiftY: to.shiftY != null ? to.shiftY : view.shiftY };
      if (opts.reduced || !(opts.ms > 0)) { Object.assign(view, target); return Promise.resolve({ done: true }); }
      return new Promise(resolve => {
        const a = unit(view.lat, view.lon), b = unit(target.lat, target.lon);
        const ang = Math.acos(Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])));
        tween = { t0: null, ms: opts.ms, a, b, from: Object.assign({}, view), to: target, hop: ang > 0.6 ? Math.min(1.2, ang * 0.35) * Math.max(view.dist, target.dist) * 0.4 : 0, resolve };
      });
    }
    function step(t, dt) {
      let moving = false;
      if (tween) {
        if (tween.t0 == null) tween.t0 = t;
        const k = Math.min(1, (t - tween.t0) / tween.ms), e = flightEase(k);
        const ll = toLL(slerp(tween.a, tween.b, e));
        view.lat = ll.lat; view.lon = ll.lon;
        view.dist = tween.from.dist + (tween.to.dist - tween.from.dist) * e + tween.hop * Math.sin(Math.PI * e);
        view.shiftX = tween.from.shiftX + (tween.to.shiftX - tween.from.shiftX) * e;
        view.shiftY = tween.from.shiftY + (tween.to.shiftY - tween.from.shiftY) * e;
        if (k >= 1) { Object.assign(view, tween.to); finish(true); }
        moving = true;
      } else if (followFn) {
        const f = followFn();
        if (f) {
          const k = 1 - Math.exp(-(dt || 16) / 250);
          const ll = toLL(slerp(unit(view.lat, view.lon), unit(f.lat, f.lon), k));
          view.lat = ll.lat; view.lon = ll.lon; if (f.dist) view.dist += (f.dist - view.dist) * k;
          moving = true;
        }
      }
      if (inertia) {
        const k = Math.exp(-(dt || 16) / 220);
        view.lon = wrap(view.lon - inertia.vx * (dt || 16)); view.lat = Math.max(-85, Math.min(85, view.lat + inertia.vy * (dt || 16)));
        inertia.vx *= k; inertia.vy *= k;
        if (Math.abs(inertia.vx) + Math.abs(inertia.vy) < 1e-4) inertia = null;
        moving = true;
      }
      return moving;
    }
    /** Drag in pixels: one frame height turns the globe by about its visible angle. */
    function degPerPx(h) { return 55 * (view.dist - 0.95) / 2.2 / Math.max(200, h); }
    function drag(dx, dy, h) {
      finish(false); followFn = null; inertia = null;
      const k = degPerPx(h);
      view.lon = wrap(view.lon - dx * k); view.lat = Math.max(-85, Math.min(85, view.lat + dy * k));
    }
    function release(vxPx, vyPx, h, reduced) { if (reduced) return; const k = degPerPx(h); inertia = { vx: vxPx * k, vy: vyPx * k }; }
    function zoom(f) { finish(false); view.dist = Math.max(lim.min, Math.min(lim.max, view.dist * f)); }
    function position() { const u = unit(view.lat, view.lon), d = view.dist * distMul; return [u[0] * d, u[1] * d, u[2] * d]; }
    return {
      view, lim, flyTo, step, drag, release, zoom, stop, position,
      follow(fn) { followFn = fn; inertia = null; },
      get following() { return !!followFn; },
      get busy() { return !!(tween || inertia || followFn); },
      set distMul(v) { distMul = v; }, get distMul() { return distMul; },
    };
  }
  return { create, unit, toLL, slerp, wrap, flightEase };
});
