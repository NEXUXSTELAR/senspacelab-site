/* SenSpaceLab — GLReplayClock: the single clock of every replay (plan v7 §4.1, §9.1 A14; contract §8.2).
 * Pure engine: no DOM, no Math.random. Classic <script> (window.GLReplayClock) and CommonJS (tests/unit/replayclock.test.js).
 *
 * One clock drives the Sun, the rotation of the Earth and the satellite (jury J2 T3): the scene and the telemetry
 * read the same instant, and the Sun comes from GLSky (core/sky.js, NOAA solar calculator), so "au soleil" in the
 * telemetry and the lit side of the Earth in the scene can never disagree.
 *
 *   create({ start, end, rate = 1, loop = false, wall = Date.now })
 *       -> { now(), set(date), play(rate?), pause(), setRate(x), playing, rate, start, end, on(type, fn) -> off, tick() }
 *       physical time is linear: t = base + (wall() - wall0) * rate, clamped to [start, end] (or wrapped if loop).
 *       events: 'tick' (tick() called by the UI on each frame), 'play', 'pause', 'seek', 'rate', 'end'.
 *   tleAt(tles, date)        -> { tle, index, ageDays } : the latest TLE whose epoch is not after the date (never a future TLE),
 *                               or null before the first one.
 *   sameDayIn2025(date)      -> Date (same month, day and UTC time, in 2025), with .shifted and .note ;
 *                               29 February -> 28 February 2025 with a note (there is no 29/02/2025).
 *   todayIn2025(now?)        -> sameDayIn2025(now || Date.now())
 *   sunAt(date)              -> { decl, eot, lat, lon, dir: { x, y, z } } : sub-solar point (Earth-fixed, deg) from GLSky
 *   sunlit(lat, lon, altKm, date) -> boolean : outside the cylindrical shadow of the Earth (sphere of the equatorial radius)
 *   dayside(lat, lon, date)  -> boolean : the ground point is on the lit hemisphere (what the scene's terminator shows)
 *   ecef(lat, lon, altKm)    -> { x, y, z } km, WGS84 geodetic -> Earth-fixed
 */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GLReplayClock = api;
})(typeof self !== 'undefined' ? self : this, function (root) {
  'use strict';
  const D2R = Math.PI / 180, R2D = 180 / Math.PI, DAY = 86400000;
  const RE = 6378.137, F = 1 / 298.257223563, E2 = F * (2 - F);
  const toMs = d => (d instanceof Date ? d.getTime() : typeof d === 'string' ? Date.parse(d) : +d);

  let SKY = null;
  function sky() {
    if (SKY) return SKY;
    if (root && root.GLSky) SKY = root.GLSky;
    else if (typeof module === 'object' && module.exports && typeof require === 'function') SKY = require('./sky.js');
    if (!SKY) throw new Error('GLReplayClock needs GLSky (assets/js/core/sky.js) loaded first');
    return SKY;
  }

  /* ---------------------------------------------------------- the clock */
  function create(opts) {
    const o = Object.assign({ rate: 1, loop: false }, opts || {});
    const wall = typeof o.wall === 'function' ? o.wall : () => Date.now();
    const start = o.start != null ? toMs(o.start) : -Infinity;
    const end = o.end != null ? toMs(o.end) : Infinity;
    let base = o.at != null ? toMs(o.at) : (isFinite(start) ? start : wall());
    let w0 = wall(), playing = false, rate = +o.rate || 1, ended = false;
    const subs = {};
    const emit = (type, v) => (subs[type] || []).slice().forEach(fn => fn(v, api));
    const clamp = t => Math.min(end, Math.max(start, t));

    function raw() { return playing ? base + (wall() - w0) * rate : base; }
    function now() {
      let t = raw();
      if (t > end || t < start) {
        if (o.loop && isFinite(start) && isFinite(end) && end > start) {
          const span = end - start;
          t = start + ((((t - start) % span) + span) % span);
          base = t; w0 = wall();
        } else {
          t = clamp(t);
          if (playing) { base = t; playing = false; ended = true; emit('pause', t); emit('end', t); }
        }
      }
      return t;
    }
    function set(d) { const t = clamp(toMs(d)); base = t; w0 = wall(); ended = false; emit('seek', t); return t; }
    function play(r) {
      if (r != null && isFinite(r) && r !== 0) setRate(r);
      const t = now();
      if ((rate > 0 && t >= end) || (rate < 0 && t <= start)) { if (!o.loop) return t; }
      base = t; w0 = wall(); playing = true; ended = false; emit('play', t); return t;
    }
    function pause() { const t = now(); base = t; w0 = wall(); if (playing) { playing = false; emit('pause', t); } return t; }
    function setRate(r) { const t = now(); base = t; w0 = wall(); rate = +r || 1; emit('rate', rate); return rate; }
    function on(type, fn) { (subs[type] = subs[type] || []).push(fn); return () => { subs[type] = (subs[type] || []).filter(f => f !== fn); }; }
    function tick() { const t = now(); emit('tick', t); return t; }

    const api = {
      now, set, play, pause, setRate, on, tick,
      get playing() { return playing; },
      get rate() { return rate; },
      get ended() { return ended; },
      start, end,
    };
    return api;
  }

  /* ---------------------------------------------------------- TLE choice: the latest one, never a future one */
  const epochCache = typeof WeakMap === 'function' ? new WeakMap() : null;
  function epochsOf(tles) {
    let e = epochCache && epochCache.get(tles);
    if (!e) {
      e = tles.map(x => (typeof x.epoch === 'number' ? x.epoch : Date.parse(x.epoch)));
      if (epochCache) epochCache.set(tles, e);
    }
    return e;
  }
  function tleAt(tles, date) {
    if (!tles || !tles.length) return null;
    const t = toMs(date), e = epochsOf(tles);
    if (!(t >= e[0])) return null;
    let lo = 0, hi = e.length - 1;
    if (t >= e[hi]) lo = hi;
    else while (hi - lo > 1) { const m = (lo + hi) >> 1; if (e[m] <= t) lo = m; else hi = m; }
    return { tle: tles[lo], index: lo, epoch: e[lo], ageDays: (t - e[lo]) / DAY };
  }

  /* ---------------------------------------------------------- "ce jour-là, en 2025" */
  const LEAP_NOTE = 'Le 29 février n’existe pas en 2025 : rejeu du 28 février 2025.';
  function sameDayIn2025(date) {
    const d = new Date(toMs(date));
    let m = d.getUTCMonth(), day = d.getUTCDate(), shifted = false;
    if (m === 1 && day === 29) { day = 28; shifted = true; }
    const out = new Date(Date.UTC(2025, m, day, d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds(), d.getUTCMilliseconds()));
    out.shifted = shifted;
    out.note = shifted ? LEAP_NOTE : null;
    return out;
  }
  function todayIn2025(now) { return sameDayIn2025(now != null ? now : Date.now()); }

  /* ---------------------------------------------------------- the Sun (GLSky) and the shadow of the Earth */
  function julian(t) { return t / DAY + 2440587.5; }
  function sunAt(date) {
    const t = toMs(date);
    const s = sky().sun(julian(t));
    const d0 = new Date(t);
    const utcH = d0.getUTCHours() + d0.getUTCMinutes() / 60 + (d0.getUTCSeconds() + d0.getUTCMilliseconds() / 1000) / 3600;
    let lon = -15 * (utcH - 12 + s.eot / 60);
    lon = ((lon + 540) % 360) - 180;
    const la = s.decl * D2R, lo = lon * D2R;
    return { decl: s.decl, eot: s.eot, lat: s.decl, lon, dir: { x: Math.cos(la) * Math.cos(lo), y: Math.cos(la) * Math.sin(lo), z: Math.sin(la) } };
  }
  function ecef(lat, lon, altKm) {
    const la = lat * D2R, lo = lon * D2R, s = Math.sin(la);
    const N = RE / Math.sqrt(1 - E2 * s * s), h = altKm || 0;
    return { x: (N + h) * Math.cos(la) * Math.cos(lo), y: (N + h) * Math.cos(la) * Math.sin(lo), z: (N * (1 - E2) + h) * s };
  }
  function sunlit(lat, lon, altKm, date) {
    const r = ecef(lat, lon, altKm), s = sunAt(date).dir;
    const dot = r.x * s.x + r.y * s.y + r.z * s.z;
    if (dot >= 0) return true;
    const px = r.x - dot * s.x, py = r.y - dot * s.y, pz = r.z - dot * s.z;
    return Math.hypot(px, py, pz) > RE;
  }
  function dayside(lat, lon, date) {
    const r = ecef(lat, lon, 0), s = sunAt(date).dir;
    return r.x * s.x + r.y * s.y + r.z * s.z > 0;
  }

  return { create, tleAt, sameDayIn2025, todayIn2025, LEAP_NOTE, sunAt, sunlit, dayside, ecef, julian, DAY, RE, D2R, R2D };
});
