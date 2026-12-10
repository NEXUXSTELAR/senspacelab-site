/* SenSpaceLab — GaindéSat-1A tracking helpers (pure, testable).
 * Works on top of satellite.js (SGP4) and a "satrec for this date" function, so the caller decides
 * which TLE is used (GLOrbit.satrecFor: always the TLE closest to the displayed date).
 *   parseTle(l1, l2)                       orbital elements read from the two lines (+ period, semi-major axis)
 *   position(sat, recFor, t)               { lat, lon, alt } or null (SGP4 error, e.g. after decay)
 *   lookFrom(sat, recFor, t, site)         { el, az, range, alt } seen from a site { lat, lon }
 *   findPasses(sat, recFor, site, t0, t1)  passes above the horizon reaching minMax (default 10°)
 *   passSignal(pass, linkFn)               does the 401.8 MHz signal close, quiet site / city
 *   groundTrack(posFn, t0, t1, stepS)      [[lon, lat], …] segments (split on SGP4 errors)
 *   orbitMeanAltitude(posFn, t, periodMin) altitude averaged over one revolution
 *   altitudeHistory(tles, posFn)           one orbit-averaged altitude per TLE epoch
 *   valueAt(series, t)                     linear interpolation in a { t, v } series
 *   raanDrift(tleA, tleB)                  rotation of the orbital plane, deg/day
 *   antipode(p)                            centre of the night hemisphere from the sub-solar point
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.GLTrack = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const MU = 398600.4418, RE = 6378.137, D2R = Math.PI / 180, R2D = 180 / Math.PI;

  // TLE epoch "YYDDD.DDDDDDDD" -> ms since 1970 (UTC)
  function tleEpoch(s) {
    const yy = +s.slice(0, 2), doy = +s.slice(2);
    const year = yy < 57 ? 2000 + yy : 1900 + yy;
    return Date.UTC(year, 0, 1) + (doy - 1) * 86400000;
  }
  // "14182-2" -> 0.14182e-2 (assumed decimal point, signed exponent)
  function expField(s) {
    const t = s.trim(); if (!t) return 0;
    const m = t.match(/^([+-]?)(\d+)([+-]\d)$/);
    if (!m) return +t;
    return (m[1] === '-' ? -1 : 1) * +('0.' + m[2]) * Math.pow(10, +m[3]);
  }

  function parseTle(l1, l2) {
    const n = +l2.slice(52, 63);                      // rev/day
    const nRad = n * 2 * Math.PI / 86400;             // rad/s
    const a = Math.cbrt(MU / (nRad * nRad));          // km, Kepler's third law
    const ecc = +('0.' + l2.slice(26, 33).trim());
    return {
      norad: l1.slice(2, 7).trim(),
      epoch: tleEpoch(l1.slice(18, 32)),
      ndot: +l1.slice(33, 43),
      bstar: expField(l1.slice(53, 61)),
      incl: +l2.slice(8, 16),
      raan: +l2.slice(17, 25),
      ecc,
      argp: +l2.slice(34, 42),
      ma: +l2.slice(43, 51),
      n,
      rev: +l2.slice(63, 68),
      period: 1440 / n,                               // minutes
      a,
      hMean: a - RE,
      hPerigee: a * (1 - ecc) - RE,
      hApogee: a * (1 + ecc) - RE,
    };
  }

  function eciAt(sat, recFor, t) {
    const rec = recFor(t); if (!rec) return null;
    const d = new Date(t);
    let pv;
    try { pv = sat.propagate(rec, d); } catch (e) { return null; }
    if (!pv || !pv.position || typeof pv.position === 'boolean') return null;
    return { r: pv.position, v: pv.velocity, gmst: sat.gstime(d) };
  }

  function position(sat, recFor, t) {
    const s = eciAt(sat, recFor, t); if (!s) return null;
    const gd = sat.eciToGeodetic(s.r, s.gmst);
    if (!isFinite(gd.height)) return null;
    return { lat: gd.latitude * R2D, lon: sat.degreesLong(gd.longitude), alt: gd.height };
  }

  function lookFrom(sat, recFor, t, site) {
    const s = eciAt(sat, recFor, t); if (!s) return null;
    const obs = { longitude: site.lon * D2R, latitude: site.lat * D2R, height: 0.02 };
    const la = sat.ecfToLookAngles(obs, sat.eciToEcf(s.r, s.gmst));
    const gd = sat.eciToGeodetic(s.r, s.gmst);
    return { el: la.elevation * R2D, az: (la.azimuth * R2D + 360) % 360, range: la.rangeSat, alt: gd.height };
  }

  /* Passes over [t0, t1]: coarse scan (60 s), horizon crossings refined to 1 s by bisection,
   * then a 10 s grid inside the pass (same grid as GLOrbit.passes / SunuGround) for the maximum and the sky track.
   * A pass already in progress at t0 starts at t0 (flag `cut`). */
  function findPasses(sat, recFor, site, t0, t1, opts) {
    const o = Object.assign({ coarse: 60000, fine: 10000, minMax: 10 }, opts || {});
    const el = t => { const l = lookFrom(sat, recFor, t, site); return l ? l.el : -90; };
    const edge = (a, b) => { // el(a) and el(b) on opposite sides of 0: bisect to 1 s
      let ea = el(a);
      while (b - a > 1000) { const m = Math.round((a + b) / 2), em = el(m); if ((em > 0) === (ea > 0)) { a = m; ea = em; } else b = m; }
      return b;
    };
    const out = [];
    let prevT = t0, prevE = el(t0), aos = prevE > 0 ? t0 : null;
    for (let t = t0 + o.coarse; ; t += o.coarse) {
      const tt = Math.min(t, t1), e = el(tt);
      if (prevE <= 0 && e > 0) aos = edge(prevT, tt);
      if (prevE > 0 && e <= 0 && aos !== null) { push(aos, edge(prevT, tt)); aos = null; }
      prevT = tt; prevE = e;
      if (tt >= t1) break;
    }
    if (aos !== null) push(aos, t1, true);
    return out;

    function push(a, b, open) {
      const p = { aos: a, los: b, maxEl: -90, tMax: a, track: [], cut: a === t0, open: !!open };
      for (let t = a; t <= b; t += o.fine) add(t);
      if (p.track.length && p.track[p.track.length - 1].t !== b) add(b);
      function add(t) {
        const l = lookFrom(sat, recFor, t, site); if (!l) return;
        p.track.push({ t, el: l.el, az: l.az, alt: l.alt });
        if (l.el > p.maxEl) { p.maxEl = l.el; p.tMax = t; p.altAtMax = l.alt; p.rangeAtMax = l.range; p.azAtMax = l.az; }
      }
      if (!p.track.length) return;
      p.aosAz = p.track[0].az; p.losAz = p.track[p.track.length - 1].az;
      p.duration = (p.los - p.aos) / 60000;
      if (p.maxEl >= o.minMax) out.push(p);
    }
  }

  /* Signal check along the pass with a link-budget function linkFn(el, altKm, env) -> { margin }.
   * env 'res' = quiet site, 'city' = noisy town (SunuGround report section 19). */
  function passSignal(pass, linkFn) {
    const res = { res: { ok: false, minutes: 0 }, city: { ok: false, minutes: 0 } };
    const tr = pass.track;
    for (let i = 0; i < tr.length; i++) {
      const dt = i + 1 < tr.length ? (tr[i + 1].t - tr[i].t) / 60000 : 0;
      for (const env of ['res', 'city']) {
        if (tr[i].el > 0 && linkFn(tr[i].el, tr[i].alt, env).margin >= 0) { res[env].ok = true; res[env].minutes += dt; }
      }
    }
    return res;
  }

  function groundTrack(posFn, t0, t1, stepS) {
    const segs = []; let cur = null;
    for (let t = t0; t <= t1; t += stepS * 1000) {
      const p = posFn(t);
      if (!p) { cur = null; continue; }
      if (!cur) { cur = []; segs.push(cur); }
      cur.push([p.lon, p.lat]);
    }
    return segs.filter(s => s.length > 1);
  }

  function orbitMeanAltitude(posFn, t, periodMin, samples) {
    const n = samples || 24; let sum = 0, k = 0;
    for (let i = 0; i < n; i++) {
      const p = posFn(t + (i / n) * periodMin * 60000);
      if (p) { sum += p.alt; k++; }
    }
    return k ? sum / k : null;
  }

  function altitudeHistory(tles, posFn, samples) {
    return tles.map(x => {
      const el = parseTle(x.l1, x.l2), t = Date.parse(x.epoch);
      return { t, v: orbitMeanAltitude(posFn, t, el.period, samples || 12) };
    }).filter(p => p.v !== null);
  }

  function valueAt(series, t) {
    if (!series.length) return null;
    if (t <= series[0].t) return series[0].v;
    const last = series[series.length - 1];
    if (t >= last.t) return last.v;
    let lo = 0, hi = series.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (series[m].t <= t) lo = m; else hi = m; }
    const a = series[lo], b = series[hi];
    return a.v + (b.v - a.v) * (t - a.t) / (b.t - a.t);
  }

  function raanDrift(a, b) {
    const ea = parseTle(a.l1, a.l2), eb = parseTle(b.l1, b.l2);
    let d = eb.raan - ea.raan; d = ((d + 540) % 360) - 180;
    return d / ((eb.epoch - ea.epoch) / 86400000);
  }

  function antipode(p) {
    return { lat: -p.lat, lon: p.lon > 0 ? p.lon - 180 : p.lon + 180 };
  }

  return { RE, MU, parseTle, tleEpoch, position, lookFrom, findPasses, passSignal, groundTrack, orbitMeanAltitude, altitudeHistory, valueAt, raanDrift, antipode };
});
