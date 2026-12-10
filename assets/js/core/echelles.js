/* SenSpaceLab — pure engine for the "Les échelles" simulation: the Earth shrunk to a 22 cm football,
 * and where the ISS, a geostationary satellite and the Moon land at that scale.
 * Builds on GLPhysics (physics.js). No DOM. UMD: window.GLEchelles in the browser, module.exports in Node.
 * Tests: tests/unit/echelles.test.js
 *
 * Model units: metres "on the ball" (ball scale). Distances measured along the vertical axis of the ball,
 * either from the ball surface (altitudes) or from the ball centre (Earth-Moon distance, centre to centre).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./physics.js'));
  else root.GLEchelles = factory(root.GLPhysics);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  const BALL_DIAMETER_M = 0.22;            // size 5 football, about 22 cm (FIFA: circumference 68-70 cm)
  const BALL_R = BALL_DIAMETER_M / 2;      // m
  const R_EARTH = P.C.R_EARTH_MEAN;        // km, mean radius 6 371 km
  const TOLERANCE = 0.3;                   // a guess within ±30 % of the scaled distance wins

  /* Objects placed above the ball. km = real distance, ref = where it is measured from.
   * ISS: ~400 km (NASA facts). GEO: altitude giving one turn per sidereal day, computed by GLPhysics.
   * Moon: mean Earth-Moon distance 384 400 km centre to centre, radius 1 737,4 km (NASA Moon facts). */
  const OBJECTS = Object.freeze({
    iss: Object.freeze({ id: 'iss', km: 400, ref: 'surface' }),
    geo: Object.freeze({ id: 'geo', km: P.geoAltitude(), ref: 'surface' }),
    lune: Object.freeze({ id: 'lune', km: 384400, ref: 'centre', radiusKm: 1737.4 }),
  });

  /** Metres on the ball per real kilometre (ball radius / Earth radius). */
  const scale = () => BALL_R / R_EARTH;
  /** Real km -> metres on the ball. */
  const toBall = km => km * scale();
  /** Metres on the ball -> real km. */
  const toReal = m => m / scale();

  /** Scaled distance of an object, in metres, measured from its reference (surface or centre). */
  function scaled(id) {
    const o = OBJECTS[id]; if (!o) throw new Error('unknown object ' + id);
    return toBall(o.km);
  }
  /** Height above the ball centre (metres) where the object sits. */
  function heightFromCentre(id) {
    const o = OBJECTS[id];
    return o.ref === 'centre' ? scaled(id) : BALL_R + scaled(id);
  }
  /** Convert a marker height above the centre (m) into the object's own measure (m from surface or centre). */
  function measureOf(id, hCentre) {
    return OBJECTS[id].ref === 'centre' ? hCentre : hCentre - BALL_R;
  }

  /** Compare a guess (metres, same reference as the object) with the truth. ratio = guess / truth. */
  function check(id, guessM, tol) {
    const t = scaled(id), ratio = guessM / t, tl = tol === undefined ? TOLERANCE : tol;
    return { truth: t, ratio, err: ratio - 1, ok: Math.abs(ratio - 1) <= tl + 1e-12 };
  }

  /** Pick a readable unit for a length in metres: mm under 1 cm, cm under 1 m, m above. */
  function unitFor(m) {
    const a = Math.abs(m);
    if (a < 0.01) return { value: m * 1000, unit: 'mm', decimals: 1 };
    if (a < 1) return { value: m * 100, unit: 'cm', decimals: 1 };
    return { value: m, unit: 'm', decimals: a < 10 ? 2 : 1 };
  }

  /* Continuous zoom: pixels per metre on a logarithmic slider u in [0, 1]. */
  function ppmFromSlider(u, ppmMin, ppmMax) {
    const t = Math.min(1, Math.max(0, u));
    return Math.exp(Math.log(ppmMin) + t * (Math.log(ppmMax) - Math.log(ppmMin)));
  }
  function sliderFromPpm(ppm, ppmMin, ppmMax) {
    const t = (Math.log(ppm) - Math.log(ppmMin)) / (Math.log(ppmMax) - Math.log(ppmMin));
    return Math.min(1, Math.max(0, t));
  }
  /** Zoom (px per metre) so that a height `span` metres above the ball surface fills `px` pixels. */
  const fitPpm = (span, px) => px / span;

  /** Scale bar: the largest 1-2-5 length (metres) that is at most `maxPx` pixels long at this zoom. */
  function niceBar(ppm, maxPx) {
    const raw = maxPx / ppm, e = Math.floor(Math.log10(raw)), b = 10 ** e;
    const m = [5, 2, 1].map(k => k * b).find(x => x <= raw + 1e-15) || b;
    return { m, px: m * ppm };
  }

  return { BALL_DIAMETER_M, BALL_R, R_EARTH, TOLERANCE, OBJECTS, scale, toBall, toReal, scaled, heightFromCentre, measureOf, check, unitFor, ppmFromSlider, sliderFromPpm, fitPpm, niceBar };
});
