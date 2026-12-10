/* SenSpaceLab — eclipse helpers for the "Escale" pages (dated sky events).
 * Pure functions, no DOM. Classic <script> (window.GLEclipse) and CommonJS for node --test.
 *
 * Geometry is the classic two-disc model, in units of the Sun's apparent radius:
 *   - k = Moon/Sun apparent size ratio (from the source of each city),
 *   - magnitude m = fraction of the Sun's diameter covered at maximum,
 *   - so the centre-to-centre distance at maximum is d = 1 + k - 2 m.
 * Between the contacts the Moon is moved in a straight line at constant speed (one speed before the
 * maximum, one after, so the published contact times are met exactly). That is a simplified drawing,
 * good enough to show the shape of the bite, not an ephemeris.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GLEclipse = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const D2R = Math.PI / 180;

  const C = Object.freeze({
    SUN_DIAMETER_KM: 1392700,     // NASA, Sun facts (https://science.nasa.gov/sun/facts/)
    AU_KM: 149597870.7,           // IAU 2012
    MOON_DISTANCE_KM: 384400,     // NASA, Moon facts (https://science.nasa.gov/moon/facts/)
    MOON_INCLINATION_DEG: 5.145,  // NASA eclipse site (https://eclipse.gsfc.nasa.gov/SEhelp/moonorbit.html)
    R_EARTH_MEAN_KM: 6371.0,
    SUNSET_ALT_DEG: -0.833,       // apparent sunset: refraction 34' + solar semi-diameter 16'
  });

  /** "16:48:38" or "16:48" -> minutes after midnight (float). */
  function hmsToMin(s) {
    const p = String(s).split(':').map(Number);
    return p[0] * 60 + (p[1] || 0) + (p[2] || 0) / 60;
  }
  /** minutes after midnight -> "17 h 59" (rounded to the nearest minute, French style). */
  function fmtHM(min) {
    let m = Math.round(min);
    m = ((m % 1440) + 1440) % 1440;
    const h = Math.floor(m / 60), mm = m % 60;
    return h + ' h ' + String(mm).padStart(2, '0');
  }

  /** Area of the intersection of two discs of radii r1, r2 whose centres are d apart. */
  function overlapArea(r1, r2, d) {
    if (d >= r1 + r2) return 0;
    if (d <= Math.abs(r1 - r2)) return Math.PI * Math.min(r1, r2) ** 2;
    const a = r1 * r1 * Math.acos((d * d + r1 * r1 - r2 * r2) / (2 * d * r1));
    const b = r2 * r2 * Math.acos((d * d + r2 * r2 - r1 * r1) / (2 * d * r2));
    const c = 0.5 * Math.sqrt((-d + r1 + r2) * (d + r1 - r2) * (d - r1 + r2) * (d + r1 + r2));
    return a + b - c;
  }
  /** Centre distance (in solar radii) for a given magnitude and size ratio. */
  function separationFromMagnitude(mag, k) { return 1 + k - 2 * mag; }
  /** Fraction of the Sun's disc area hidden by the Moon at distance d (solar radii). */
  function obscurationAt(d, k) { return overlapArea(1, k, d) / Math.PI; }
  /** Fraction of the Sun's disc area hidden at maximum, from magnitude and size ratio. */
  function obscuration(mag, k) { return obscurationAt(separationFromMagnitude(mag, k), k); }
  /** Magnitude (fraction of the diameter covered) at distance d. */
  function magnitudeAt(d, k) { return Math.max(0, (1 + k - d) / 2); }

  /**
   * Position of the Moon's centre relative to the Sun's centre at time t (minutes), in solar radii.
   * x runs along the Moon's apparent path (negative before maximum), y is the closest distance.
   * ev = { c1, max, c4 } in minutes, mag, k.
   */
  function moonOffset(t, ev) {
    const k = ev.k, dmin = separationFromMagnitude(ev.mag, k);
    const half = Math.sqrt(Math.max(0, (1 + k) ** 2 - dmin * dmin)); // along-track distance at contact
    let x;
    if (t <= ev.max) x = -half * (ev.max - t) / (ev.max - ev.c1);
    else x = half * (t - ev.max) / (ev.c4 - ev.max);
    return { x, y: dmin, d: Math.hypot(x, dmin) };
  }
  /** Linear interpolation of the Sun's altitude between published points [[min, deg], ...] (extrapolates at the ends). */
  function altitudeAt(t, pts) {
    const p = pts.slice().sort((a, b) => a[0] - b[0]);
    let i = 0;
    while (i < p.length - 2 && t > p[i + 1][0]) i++;
    const [t0, a0] = p[i], [t1, a1] = p[i + 1];
    return a0 + (a1 - a0) * (t - t0) / (t1 - t0);
  }
  /** Time (minutes) of apparent sunset, extrapolating the altitude line through the maximum and the last contact. */
  function sunsetMin(pts) {
    const p = pts.slice().sort((a, b) => a[0] - b[0]);
    const [t0, a0] = p[p.length - 2], [t1, a1] = p[p.length - 1];
    return t0 + (C.SUNSET_ALT_DEG - a0) * (t1 - t0) / (a1 - a0);
  }

  /** Whole days, hours, minutes from now to target (ms timestamps). */
  function countdown(nowMs, targetMs) {
    const diff = targetMs - nowMs;
    if (diff <= 0) return { past: true, days: 0, hours: 0, minutes: 0, totalMin: Math.floor(diff / 60000) };
    const totalMin = Math.floor(diff / 60000);
    return { past: false, days: Math.floor(totalMin / 1440), hours: Math.floor((totalMin % 1440) / 60), minutes: totalMin % 60, totalMin };
  }

  /** Diameter (mm) of the Sun's image behind a pinhole, for a pinhole-to-screen distance in metres (mean Earth-Sun distance). */
  function pinholeImageMm(distanceM, sunDistanceKm) {
    return distanceM * 1000 * C.SUN_DIAMETER_KM / (sunDistanceKm || C.AU_KM);
  }
  /** How far (km) above or below the Earth-Sun line the Moon can pass at new moon, given the 5.145 deg tilt. */
  function moonMaxOffsetKm() { return C.MOON_DISTANCE_KM * Math.tan(C.MOON_INCLINATION_DEG * D2R); }

  return { C, hmsToMin, fmtHM, overlapArea, separationFromMagnitude, obscurationAt, obscuration, magnitudeAt, moonOffset, altitudeAt, sunsetMin, countdown, pinholeImageMm, moonMaxOffsetKm };
});
