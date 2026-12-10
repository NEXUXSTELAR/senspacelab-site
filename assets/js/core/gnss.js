/* SenSpaceLab — 2-D satellite positioning teaching model (a flat map, distances in km).
 * Pure engine (no DOM). UMD: window.GLGnss in the browser, module.exports in Node.
 * Each "satellite" i sits at a known point (x, y). The receiver measures the travel time of the
 * signal and turns it into a distance d = c * dt. A receiver clock error adds the same c * err to
 * every distance. The position is the least-squares point (physics.trilaterate, Gauss-Newton).
 */
(function (root, factory) {
  const P = (typeof module === 'object' && module.exports) ? require('./physics.js') : root.GLPhysics;
  const api = factory(P);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GLGnss = api;
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

  /** Signal travel time (s) over dKm at the speed of light. */
  function travelTime(dKm) { return dKm / P.C.C_LIGHT; }
  /** Measured distances (km) from each satellite to the receiver, with a receiver clock error (s). */
  function measure(sats, truth, clockErrS = 0) {
    const bias = P.clockErrorToDistanceKm(clockErrS);
    return sats.map(s => ({ x: s.x, y: s.y, d: dist(s, truth) + bias, dt: travelTime(dist(s, truth)) + clockErrS }));
  }
  /** Intersection points of two circles {x, y, d}. Returns 0, 1 or 2 points. */
  function circleIntersections(a, b) {
    const D = dist(a, b);
    if (D === 0 || D > a.d + b.d || D < Math.abs(a.d - b.d)) return [];
    const l = (a.d * a.d - b.d * b.d + D * D) / (2 * D);
    const h = Math.sqrt(Math.max(a.d * a.d - l * l, 0));
    const ux = (b.x - a.x) / D, uy = (b.y - a.y) / D;
    const mx = a.x + l * ux, my = a.y + l * uy;
    if (h < 1e-9) return [{ x: mx, y: my }];
    return [{ x: mx - h * uy, y: my + h * ux }, { x: mx + h * uy, y: my - h * ux }];
  }
  /** Position fix from >= 3 measured circles; guess = centroid of the satellites. */
  function fix(circles) {
    const g = circles.reduce((s, c) => ({ x: s.x + c.x / circles.length, y: s.y + c.y / circles.length }), { x: 0, y: 0 });
    return P.trilaterate(circles, g);
  }
  /** Distance (km) between the fix and the truth. */
  function positionError(sats, truth, clockErrS) {
    const f = fix(measure(sats, truth, clockErrS));
    return { fix: f, errorKm: dist(f, truth) };
  }

  return { dist, travelTime, measure, circleIntersections, fix, positionError };
});
