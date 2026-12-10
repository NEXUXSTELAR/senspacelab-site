/* SenSpaceLab v7 — orbital lifetime and re-entry engine (GLLifetime, lot B). Pure: no DOM, no unseeded randomness.
 * Classic <script> (window.GLLifetime) and CommonJS (tests/unit/lifetime.test.js).
 *
 * Model: the decay formulas of the Australian Space Weather Services (IPS Radio and Space Services, "Satellite Orbital
 * Decay Calculations", update by R. Panwar; PDF opened on 4/12/2026, see methode.html?m=lifetime):
 *   T = 900 + 2.5 (F10.7 - 70) + 1.5 Ap   (K, exospheric temperature)
 *   m = 27 - 0.012 (h - 200)              (valid for 180 < h < 500 km)
 *   H = T / m                             (km, scale height)
 *   ρ = 6e-10 exp(-(h - 175) / H)         (kg/m³)
 *   dP/dt = -3 π a ρ B                    (B = Cd A / m, m²/kg; period P, semi-major axis a in metres)
 *   re-entry when h reaches 180 km ; irreducible uncertainty about 10 % of the remaining lifetime (same document).
 * Anchoring on GaindéSat-1A: B is fitted (calibrateB) so that the model joins the first and the last public TLE of 1A
 * (CelesTrak, window.GL_TLES, read by GLDecay.series). With a constant F10.7 between 150 and 200 the fit gives B from about
 * 0.039 to 0.022 m²/kg; DEFAULT_B = 0.028 m²/kg (calibration value of the v7 plan, §7.2) lies inside that bracket (tested).
 * Domain: circular orbit, 180-500 km; above 500 km the density law is extrapolated (outOfDomain = true, said on the page).
 * Units: km, days, m²/kg; F10.7 in solar flux units, Ap (planetary index).
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GLLifetime = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const MU = 398600.4418e9;      // m³/s², GM of the Earth (WGS-84)
  const RE = 6378.137;           // km, equatorial radius (WGS-84)
  const REENTRY_KM = 180;        // SWS document: the satellite is considered re-entered at 180 km
  const DOMAIN = Object.freeze({ minKm: 180, maxKm: 500 });
  const UNCERTAINTY = 0.10;      // SWS document: about 10 % of the remaining lifetime
  const DEFAULT_B = 0.028;       // m²/kg, inside the bracket fitted on the public TLEs of GaindéSat-1A (see calibrateB)
  // Reference levels of solar activity (F10.7, sfu). Round values chosen as landmarks (H); the SWS document gives the
  // observed range, from about 65 to more than 300.
  const SCENARIOS = Object.freeze({
    calme: { label: 'Soleil calme', f107: 70, ap: 15 },
    moyen: { label: 'Activité moyenne', f107: 110, ap: 15 },
    fort: { label: 'Activité forte', f107: 150, ap: 15 },
    maximum: { label: 'Maximum solaire', f107: 200, ap: 15 },
  });

  const inDomain = hKm => hKm >= DOMAIN.minKm && hKm <= DOMAIN.maxKm;
  /** Atmospheric density (kg/m³) at hKm for F10.7 and Ap (SWS formula). */
  function density(hKm, f107, ap) {
    const T = 900 + 2.5 * (f107 - 70) + 1.5 * ap;
    const m = 27 - 0.012 * (hKm - 200);
    const H = T / m;
    return 6e-10 * Math.exp(-(hKm - 175) / H);
  }
  const periodOf = aM => 2 * Math.PI * Math.sqrt(aM ** 3 / MU);
  const aOfPeriod = P => Math.cbrt(MU * (P / (2 * Math.PI)) ** 2);
  function solarFn(solar) {
    if (typeof solar === 'function') return solar;
    const s = Object.assign({ f107: 150, ap: 15 }, solar || {});
    return () => s;
  }

  /**
   * Decay of a circular orbit. { h0Km, B = DEFAULT_B, solar: { f107, ap } | fn(day) -> { f107, ap }, dtS = 3600,
   * maxDays = 36500, t0Ms (optional), storms: [{ fromDay, toDay, ap }] }
   * Euler integration of the period, one step per hour. Returns { series: [{ day, hKm }] (one point a day),
   * reentryDay (null if beyond maxDays), reentryMs, outOfDomain, uncertaintyDays }.
   */
  function decay(o) {
    const B = o.B == null ? DEFAULT_B : o.B, dt = o.dtS || 3600, maxDays = o.maxDays || 36500, sol = solarFn(o.solar);
    const storms = o.storms || [];
    let a = (RE + o.h0Km) * 1000, t = 0, nextSample = 0;
    const series = [];
    let reentry = null;
    while (t / 86400 <= maxDays) {
      const h = a / 1000 - RE, day = t / 86400;
      if (day >= nextSample) { series.push({ day: Math.round(day), hKm: h }); nextSample += 1; }
      if (h <= REENTRY_KM) { reentry = day; if (series[series.length - 1].day !== day) series.push({ day, hKm: h }); break; }
      const s = sol(day);
      let ap = s.ap;
      for (const st of storms) if (day >= st.fromDay && day < st.toDay) ap = Math.max(ap, st.ap);
      const P = periodOf(a);
      const dP = -3 * Math.PI * a * density(h, s.f107, ap) * B * dt;
      a = aOfPeriod(P + dP);
      t += dt;
    }
    return {
      series, reentryDay: reentry, reentryMs: reentry != null && o.t0Ms != null ? o.t0Ms + reentry * 86400000 : null,
      outOfDomain: o.h0Km > DOMAIN.maxKm, extrapolatedKm: Math.max(0, o.h0Km - DOMAIN.maxKm),
      uncertaintyDays: reentry != null ? UNCERTAINTY * reentry : null, B,
    };
  }
  /** Days from h0Km to re-entry (convenience). */
  function lifetimeDays(h0Km, B, f107, ap = 15) { return decay({ h0Km, B, solar: { f107, ap } }).reentryDay; }
  /** Altitude (km) of the model after `days`, from h0Km. */
  function altitudeAfter(h0Km, days, B, solar) {
    const r = decay({ h0Km, B, solar, maxDays: days });
    return r.series[Math.min(r.series.length - 1, Math.round(days))].hKm;
  }

  /**
   * Fit B so that the model, started at the first point of a real series, reaches the altitude of its last point at
   * the same date (bisection on B). series: [{ t (ms), h (km) }] (GLDecay.series(GL_TLES)). solar: as in decay().
   * The end point is the last one still above endKm (default 200 km: the model stops at 180 km).
   * Returns { B, days, h0Km, h1Km }.
   */
  function calibrateB(series, solar, endKm = 200) {
    const first = series[0], above = series.filter(p => p.h >= endKm), last = above[above.length - 1];
    const days = (last.t - first.t) / 86400000;
    const reachedAt = B => { const r = decay({ h0Km: first.h, B, solar, maxDays: days * 3 }); const p = r.series.find(x => x.hKm <= last.h); return p ? p.day : Infinity; };
    let lo = 0.001, hi = 0.5;
    for (let i = 0; i < 40; i++) { const m = Math.sqrt(lo * hi); if (reachedAt(m) > days) lo = m; else hi = m; }
    return { B: Math.sqrt(lo * hi), days, h0Km: first.h, h1Km: last.h };
  }
  /** Real versus model on the same days: [{ day, realKm, modelKm }] for a fitted B (superposition plot of 1A). */
  function compare(series, B, solar) {
    const first = series[0], last = series[series.length - 1], days = Math.ceil((last.t - first.t) / 86400000);
    const r = decay({ h0Km: first.h, B, solar, maxDays: days + 1 });
    return series.map(p => { const d = (p.t - first.t) / 86400000, k = Math.min(r.series.length - 1, Math.round(d)); return { day: d, realKm: p.h, modelKm: r.series[k].hKm }; });
  }

  return { MU, RE, REENTRY_KM, DOMAIN, UNCERTAINTY, DEFAULT_B, SCENARIOS, inDomain, density, decay, lifetimeDays, altitudeAfter, calibrateB, compare };
});
