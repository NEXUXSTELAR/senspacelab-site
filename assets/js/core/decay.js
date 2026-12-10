/* SenSpaceLab — orbital decay of GaindéSat-1A read from its published TLEs (pure, testable).
 * No DOM. Classic <script> (window.GLDecay, file:// friendly) and CommonJS for node --test (tests/unit/decay.test.js).
 *
 *   meanAltitude(n)                 mean altitude (km) from the mean motion n (rev/day), Kepler's third law
 *   series(tles)                    [{ t, n, h, rev, src }] sorted by epoch, from window.GL_TLES-like records
 *   altitudeAt(s, t)                mean altitude at t (linear between two TLEs, clamped at the ends)
 *   meanMotionAt(s, t)              revolutions per day at t (same interpolation)
 *   revsAt(s, t)                    revolutions done at t: counter of the first TLE + integral of n dt (trapezoids)
 *   descentRate(s, t, windowDays)   km lost per day around t (centred difference over the window, one-sided at the ends)
 *   firstCrossing(s, kmPerDay, w)   first time the descent rate reaches kmPerDay (null if never)
 *   durationParts(t0, t1)           calendar difference { months, days, totalDays } in UTC
 *
 * Units: km, ms since 1970 (UTC) for dates, rev/day. Constants: WGS-84 (same as physics.js).
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GLDecay = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const MU = 398600.4418;   // km^3/s^2, GM of the Earth (WGS-84)
  const RE = 6378.137;      // km, equatorial radius (WGS-84)
  const DAY = 86400000;     // ms

  /** a = (GM / w^2)^(1/3) with w = 2 pi n / 86400 rad/s; altitude = a - RE. */
  function meanAltitude(n) {
    const w = n * 2 * Math.PI / 86400;
    return Math.cbrt(MU / (w * w)) - RE;
  }

  function series(tles) {
    return tles.map(x => {
      const n = +x.l2.slice(52, 63);
      return { t: Date.parse(x.epoch), n, h: meanAltitude(n), rev: +x.l2.slice(63, 68), src: x.src || '' };
    }).filter(p => isFinite(p.t) && p.n > 0).sort((a, b) => a.t - b.t);
  }

  // index i such that s[i].t <= t < s[i+1].t (assumes s[0].t <= t < last.t)
  function seg(s, t) {
    let lo = 0, hi = s.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (s[m].t <= t) lo = m; else hi = m; }
    return lo;
  }
  function interp(s, key, t) {
    if (!s.length) return null;
    if (t <= s[0].t) return s[0][key];
    const last = s[s.length - 1];
    if (t >= last.t) return last[key];
    const i = seg(s, t), a = s[i], b = s[i + 1];
    return a[key] + (b[key] - a[key]) * (t - a.t) / (b.t - a.t);
  }
  const altitudeAt = (s, t) => interp(s, 'h', t);
  const meanMotionAt = (s, t) => interp(s, 'n', t);

  /** Revolutions at t. Starts from the revolution counter of the first TLE (line 2, columns 64-68),
   * then adds the integral of the mean motion (linear between TLEs, so each piece is a trapezoid). */
  function revsAt(s, t) {
    if (!s.length) return null;
    const last = s[s.length - 1];
    const tt = Math.min(Math.max(t, s[0].t), last.t);
    let rev = s[0].rev;
    for (let i = 0; i + 1 < s.length && s[i].t < tt; i++) {
      const a = s[i], b = s[i + 1], tb = Math.min(b.t, tt);
      const nb = a.n + (b.n - a.n) * (tb - a.t) / (b.t - a.t);
      rev += (a.n + nb) / 2 * (tb - a.t) / DAY;
    }
    return rev;
  }

  /** Altitude lost per day (positive when it goes down) over a window centred on t, clipped to the data. */
  function descentRate(s, t, windowDays) {
    if (s.length < 2) return 0;
    const w = (windowDays || 7) * DAY;
    const t0 = s[0].t, t1 = s[s.length - 1].t;
    let a = Math.max(t0, t - w / 2), b = Math.min(t1, t + w / 2);
    if (b - a < w / 2) { if (a === t0) b = Math.min(t1, a + w / 2); else a = Math.max(t0, b - w / 2); }
    if (b <= a) return 0;
    return (altitudeAt(s, a) - altitudeAt(s, b)) / ((b - a) / DAY);
  }

  function firstCrossing(s, kmPerDay, windowDays, stepHours) {
    if (s.length < 2) return null;
    const step = (stepHours || 6) * 3600000, t1 = s[s.length - 1].t;
    for (let t = s[0].t; t <= t1; t += step) if (descentRate(s, t, windowDays) >= kmPerDay) return t;
    return descentRate(s, t1, windowDays) >= kmPerDay ? t1 : null;
  }

  /** Whole months then days between two UTC dates (t1 >= t0), as on a calendar. */
  function durationParts(t0, t1) {
    const a = new Date(t0), b = new Date(t1);
    let months = (b.getUTCFullYear() - a.getUTCFullYear()) * 12 + (b.getUTCMonth() - a.getUTCMonth());
    let anchor = Date.UTC(a.getUTCFullYear(), a.getUTCMonth() + months, a.getUTCDate());
    if (anchor > Date.UTC(b.getUTCFullYear(), b.getUTCMonth(), b.getUTCDate())) { months--; anchor = Date.UTC(a.getUTCFullYear(), a.getUTCMonth() + months, a.getUTCDate()); }
    const days = Math.round((Date.UTC(b.getUTCFullYear(), b.getUTCMonth(), b.getUTCDate()) - anchor) / DAY);
    return { months, days, totalDays: (t1 - t0) / DAY };
  }

  return { MU, RE, DAY, meanAltitude, series, altitudeAt, meanMotionAt, revsAt, descentRate, firstCrossing, durationParts };
});
