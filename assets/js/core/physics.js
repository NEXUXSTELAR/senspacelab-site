/* SenSpaceLab — pure physics engine shared by every simulation.
 * No DOM, no globals except the export. Works as a classic <script> (file:// friendly, offline)
 * and as a CommonJS module for the Node unit tests (tests/unit/physics.test.js).
 *
 * Units: km, s, kg unless stated. Constants: IERS / WGS-84 / CODATA values, cited in docs/SOURCES.md.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GLPhysics = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const D2R = Math.PI / 180, R2D = 180 / Math.PI;

  const C = Object.freeze({
    MU_EARTH: 398600.4418,      // km^3/s^2, GM of the Earth (WGS-84 / IERS)
    R_EARTH: 6378.137,          // km, equatorial radius (WGS-84)
    R_EARTH_MEAN: 6371.0,       // km, mean radius
    G0: 9.80665,                // m/s^2, standard gravity
    SIDEREAL_DAY: 86164.0905,   // s
    C_LIGHT: 299792.458,        // km/s
    BOLTZMANN_DBW: -228.6,      // dBW/K/Hz, 10 log10(k)
    SOLAR_CONSTANT: 1361,       // W/m^2 at 1 AU (TSI, Kopp & Lean 2011)
  });

  /* ---------------------------------------------------------- orbits (circular) */
  const radius = (hKm) => C.R_EARTH + hKm;
  /** Circular orbital speed v = sqrt(mu / r), km/s. */
  function circularSpeed(hKm) { return Math.sqrt(C.MU_EARTH / radius(hKm)); }
  /** Period of a circular orbit, T = 2 pi sqrt(r^3 / mu), seconds (Kepler's third law). */
  function period(hKm) { const r = radius(hKm); return 2 * Math.PI * Math.sqrt(r ** 3 / C.MU_EARTH); }
  /** Escape speed v = sqrt(2 mu / r), km/s. */
  function escapeSpeed(hKm) { return Math.sqrt(2 * C.MU_EARTH / radius(hKm)); }
  /** Altitude for a given period (inverse Kepler III), km. */
  function altitudeForPeriod(Ts) { return Math.cbrt(C.MU_EARTH * (Ts / (2 * Math.PI)) ** 2) - C.R_EARTH; }
  /** Geostationary altitude: period = one sidereal day. */
  function geoAltitude() { return altitudeForPeriod(C.SIDEREAL_DAY); }
  /** Orbits per day. */
  function revsPerDay(hKm) { return 86400 / period(hKm); }
  /** Local gravity at altitude, m/s^2. */
  function gravityAt(hKm) { return C.MU_EARTH / radius(hKm) ** 2 * 1000; }

  /* ---------------------------------------------------------- Newton's cannon
   * 2-D point-mass integration around a spherical Earth, launched horizontally from a
   * mountain of height h0 (km) with speed v0 (km/s). Velocity-Verlet, fixed step.
   * Returns sampled trajectory and outcome: 'crash' | 'orbit' | 'escape'.
   */
  function newtonCannon(v0, h0 = 100, opts = {}) {
    const dt = opts.dt || 2, maxT = opts.maxT || 6 * 3600, sampleEvery = opts.sampleEvery || 10;
    const R = C.R_EARTH;
    let x = 0, y = R + h0, vx = v0, vy = 0;
    const acc = (px, py) => { const r = Math.hypot(px, py), k = -C.MU_EARTH / r ** 3; return [k * px, k * py]; };
    let [ax, ay] = acc(x, y);
    const pts = [[x, y]];
    let angle = 0, prevA = Math.atan2(x, y), outcome = null, t = 0, i = 0, rMax = R + h0;
    const energy = 0.5 * v0 * v0 - C.MU_EARTH / (R + h0);
    while (t < maxT) {
      x += vx * dt + 0.5 * ax * dt * dt; y += vy * dt + 0.5 * ay * dt * dt;
      const [nax, nay] = acc(x, y);
      vx += 0.5 * (ax + nax) * dt; vy += 0.5 * (ay + nay) * dt; ax = nax; ay = nay;
      t += dt; i++;
      const r = Math.hypot(x, y); rMax = Math.max(rMax, r);
      const a = Math.atan2(x, y); let da = a - prevA;
      if (da < -Math.PI) da += 2 * Math.PI; if (da > Math.PI) da -= 2 * Math.PI;
      angle += da; prevA = a;
      if (i % sampleEvery === 0) pts.push([x, y]);
      if (r <= R) { outcome = 'crash'; pts.push([x, y]); break; }
      if (energy >= 0 && r > 12 * R) { outcome = 'escape'; pts.push([x, y]); break; }
      if (Math.abs(angle) >= 2 * Math.PI) { outcome = 'orbit'; pts.push([x, y]); break; }
    }
    if (!outcome) outcome = energy >= 0 ? 'escape' : 'orbit';
    return { outcome, points: pts, time: t, rangeKm: Math.abs(angle) * R, rMax, energy };
  }

  /* ---------------------------------------------------------- rockets */
  /** Tsiolkovsky: delta-v = Isp g0 ln(m0/mf), returned in km/s. Isp in s. */
  function deltaV(isp, m0, mf) { return isp * C.G0 * Math.log(m0 / mf) / 1000; }
  /** Multi-stage delta-v. stages: [{ isp, prop, dry }] bottom first; payload kg. */
  function stagedDeltaV(stages, payload) {
    let total = 0; const per = [];
    for (let i = 0; i < stages.length; i++) {
      const above = stages.slice(i + 1).reduce((s, st) => s + st.prop + st.dry, 0) + payload;
      const m0 = above + stages[i].prop + stages[i].dry, mf = above + stages[i].dry;
      const dv = deltaV(stages[i].isp, m0, mf); per.push(dv); total += dv;
    }
    return { total, per };
  }
  /** Rough delta-v budget to reach a low circular orbit: orbital speed + ~1.5-2 km/s losses (gravity, drag). */
  const LEO_LOSSES = 1.7;
  function deltaVToLEO(hKm = 500) { return circularSpeed(hKm) + LEO_LOSSES; }

  /* ---------------------------------------------------------- radio link */
  function slantRange(elDeg, hKm) {
    const e = elDeg * D2R, RE = C.R_EARTH;
    return Math.sqrt((RE + hKm) ** 2 - (RE * Math.cos(e)) ** 2) - RE * Math.sin(e);
  }
  /** Free-space path loss (dB), d in km, f in MHz. */
  function fspl(dKm, fMHz) { return 20 * Math.log10(dKm) + 20 * Math.log10(fMHz) + 32.44; }
  // GaindéSat-1A downlink hypotheses — SunuGround report section 19 / docs/couverture_sol_agent.md section 5.
  const LINK = Object.freeze({ f: 401.8, rb: 2400, eirp: -1, lpol: 3, latm: 0.5, tQuiet: 410, tCity: 950, threshold: 12, margin: 3, yagiGain: 11 });
  const FIXED_GAIN = [[0, -6], [5, -3], [10, -1], [20, 1], [30, 2.5], [45, 3.5], [90, 4]];
  function fixedAntennaGain(el) {
    for (let i = 1; i < FIXED_GAIN.length; i++) {
      const [e1, g1] = FIXED_GAIN[i - 1], [e2, g2] = FIXED_GAIN[i];
      if (el <= e2) return g1 + (g2 - g1) * (Math.max(el, e1) - e1) / (e2 - e1);
    }
    return 4;
  }
  /** Downlink budget. ant: 'fixed' | 'yagi'; env: 'quiet' | 'city'. Returns Eb/N0 and verdict. */
  function linkBudget(elDeg, hKm, ant = 'fixed', env = 'quiet', over = {}) {
    const L = Object.assign({}, LINK, over);
    const d = slantRange(Math.max(elDeg, 0), hKm);
    const loss = fspl(d, L.f);
    const gr = ant === 'fixed' ? fixedAntennaGain(elDeg) : L.yagiGain;
    const c = L.eirp - loss - L.lpol - L.latm + gr;
    const tsys = env === 'quiet' ? L.tQuiet : L.tCity;
    const n0 = C.BOLTZMANN_DBW + 10 * Math.log10(tsys);
    const cn0 = c - n0;
    const ebn0 = cn0 - 10 * Math.log10(L.rb);
    const need = L.threshold + L.margin;
    const verdict = ebn0 >= need ? 'clear' : ebn0 >= L.threshold ? 'marginal' : 'lost';
    return { d, fspl: loss, gr, c, tsys, n0, cn0, ebn0, need, margin: ebn0 - need, verdict };
  }
  /** Lowest elevation where the link closes with margin (bisection on 0..90). */
  function minElevationForLink(hKm, ant = 'fixed', env = 'quiet') {
    if (linkBudget(90, hKm, ant, env).margin < 0) return null;
    if (linkBudget(0, hKm, ant, env).margin >= 0) return 0;
    let lo = 0, hi = 90;
    for (let k = 0; k < 50; k++) { const m = (lo + hi) / 2; if (linkBudget(m, hKm, ant, env).margin >= 0) hi = m; else lo = m; }
    return hi;
  }

  /* ---------------------------------------------------------- Doppler */
  /** Received frequency for radial speed vr (km/s, positive = receding). */
  function doppler(fHz, vrKms) { return fHz * (1 - vrKms / C.C_LIGHT); }
  /** Radial (range-rate) speed of a satellite passing overhead in a flat-pass approximation.
   * x: along-track ground distance from closest approach (km), h altitude, v ground speed (km/s). */
  function rangeRate(xKm, hKm, vKms) { return vKms * xKm / Math.hypot(xKm, hKm); }

  /* ---------------------------------------------------------- GNSS (2-D trilateration teaching model) */
  /** Least-squares 2-D position from >= 3 anchors [{x,y,d}] (Gauss-Newton). */
  function trilaterate(anchors, guess = { x: 0, y: 0 }) {
    let x = guess.x, y = guess.y;
    for (let it = 0; it < 30; it++) {
      let a11 = 0, a12 = 0, a22 = 0, b1 = 0, b2 = 0;
      for (const p of anchors) {
        const dx = x - p.x, dy = y - p.y, r = Math.hypot(dx, dy) || 1e-9;
        const jx = dx / r, jy = dy / r, res = p.d - r;
        a11 += jx * jx; a12 += jx * jy; a22 += jy * jy; b1 += jx * res; b2 += jy * res;
      }
      const det = a11 * a22 - a12 * a12; if (Math.abs(det) < 1e-12) break;
      const sx = (a22 * b1 - a12 * b2) / det, sy = (a11 * b2 - a12 * b1) / det;
      x += sx; y += sy; if (Math.hypot(sx, sy) < 1e-9) break;
    }
    const rms = Math.sqrt(anchors.reduce((s, p) => s + (p.d - Math.hypot(x - p.x, y - p.y)) ** 2, 0) / anchors.length);
    return { x, y, rms };
  }
  /** Distance error from a clock error (s): light travels 300 km per millisecond. */
  function clockErrorToDistanceKm(dtS) { return dtS * C.C_LIGHT; }

  /* ---------------------------------------------------------- energy on board */
  /** Fraction of a circular orbit spent in Earth's cylindrical shadow, for beta angle (deg). */
  function eclipseFraction(hKm, betaDeg = 0) {
    const r = radius(hKm), b = Math.abs(betaDeg) * D2R;
    const betaStar = Math.asin(C.R_EARTH / r);
    if (b >= betaStar) return 0;
    return Math.acos(Math.sqrt(hKm * hKm + 2 * C.R_EARTH * hKm) / (r * Math.cos(b))) / Math.PI;
  }
  /** Simple orbit-average energy balance (Wh per orbit). panelW: peak panel power, loadW: average consumption. */
  function energyBalance(hKm, panelW, loadW, betaDeg = 0, cosineFactor = 0.64) {
    const T = period(hKm) / 3600, f = eclipseFraction(hKm, betaDeg);
    const produced = panelW * cosineFactor * T * (1 - f), consumed = loadW * T;
    return { periodH: T, eclipseFraction: f, producedWh: produced, consumedWh: consumed, netWh: produced - consumed };
  }

  /* ---------------------------------------------------------- remote sensing */
  /** NDVI = (NIR - Red) / (NIR + Red). */
  function ndvi(nir, red) { return (nir + red) === 0 ? 0 : (nir - red) / (nir + red); }
  /** Ground sample distance (m) of a camera: altitude (km) * pixel pitch (um) / focal (mm). */
  function gsd(hKm, pixelUm, focalMm) { return hKm * 1000 * (pixelUm * 1e-6) / (focalMm * 1e-3); }

  /* ---------------------------------------------------------- telemetry decoding */
  function hexToBytes(hex) { return (hex.replace(/\s+/g, '').match(/../g) || []).map(b => parseInt(b, 16)); }
  /** GaindéSat-1A battery voltage byte: raw * 20 mV (SunuGround, annex A). Returns volts. */
  function decodeBatteryVoltage(byte) { return byte * 20 / 1000; }
  function toBinary(byte) { return byte.toString(2).padStart(8, '0'); }

  /* ---------------------------------------------------------- geometry on the sphere */
  function greatCircleKm(lat1, lon1, lat2, lon2) {
    const p1 = lat1 * D2R, p2 = lat2 * D2R, dp = p2 - p1, dl = (lon2 - lon1) * D2R;
    const a = Math.sin(dp / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2;
    return 2 * C.R_EARTH_MEAN * Math.asin(Math.sqrt(a));
  }
  /** Footprint half-angle (deg of great circle) for a minimum elevation. */
  function footprintDeg(hKm, minEl = 10) {
    const e = minEl * D2R;
    return (Math.acos(C.R_EARTH * Math.cos(e) / (C.R_EARTH + hKm)) - e) * R2D;
  }
  /** Horizon distance (km along ground) seen from altitude h with minimum elevation. */
  function footprintRadiusKm(hKm, minEl = 10) { return footprintDeg(hKm, minEl) * D2R * C.R_EARTH; }

  return {
    C, D2R, R2D,
    circularSpeed, period, escapeSpeed, altitudeForPeriod, geoAltitude, revsPerDay, gravityAt,
    newtonCannon,
    deltaV, stagedDeltaV, deltaVToLEO, LEO_LOSSES,
    slantRange, fspl, LINK, fixedAntennaGain, linkBudget, minElevationForLink,
    doppler, rangeRate,
    trilaterate, clockErrorToDistanceKm,
    eclipseFraction, energyBalance,
    ndvi, gsd,
    hexToBytes, decodeBatteryVoltage, toBinary,
    greatCircleKm, footprintDeg, footprintRadiusKm,
  };
});
