/* SenSpaceLab orbit engine.
 * SGP4 (satellite.js 5.0.0) on the real GaindéSat-1A TLE history (SunuGround/data/work_agent_rentree/tle_propres.csv),
 * illumination by apparent discs (same method as SunuGround/src/sunuground/orbit/geometry.py, report section 6),
 * link budget with the hypotheses of SunuGround report section 19 / docs/couverture_sol_agent.md section 5.
 */
(function () {
  const D2R = Math.PI / 180, R2D = 180 / Math.PI;
  const RE = 6378.137, R_SUN = 696000;
  const sat = window.satellite;
  const TLES = window.GL_TLES;
  const epochs = TLES.map(t => Date.parse(t.epoch));
  const recCache = new Map();

  const MISSION_START = Date.parse('2024-08-29T16:11:44Z'); // first TLE in the cleaned set
  const MISSION_END = Date.parse('2026-01-21T04:56:42Z');   // last TLE published before re-entry

  // Sites. Coordinates are approximate town centres (to be refined per school).
  const VILLAGES = [
    { id: 'diass', name: 'Toglou / Diass', region: 'Thiès', lat: 14.63, lon: -17.08 },
    { id: 'kaolack', name: 'Kaolack', region: 'Kaolack', lat: 14.152, lon: -16.073 },
    { id: 'ziguinchor', name: 'Ziguinchor', region: 'Ziguinchor', lat: 12.565, lon: -16.272 },
    { id: 'saintlouis', name: 'Saint-Louis', region: 'Saint-Louis', lat: 16.026, lon: -16.489 },
    { id: 'matam', name: 'Matam', region: 'Matam', lat: 15.656, lon: -13.255 },
  ];

  function tleIndex(t) {
    let lo = 0, hi = epochs.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (epochs[m] <= t) lo = m; else hi = m; }
    return Math.abs(epochs[lo] - t) <= Math.abs(epochs[hi] - t) ? lo : hi;
  }
  function satrecFor(t) {
    const i = tleIndex(t);
    if (!recCache.has(i)) recCache.set(i, sat.twoline2satrec(TLES[i].l1, TLES[i].l2));
    return { rec: recCache.get(i), tle: TLES[i], index: i };
  }

  function sunEci(t) {
    const jd = t / 86400000 + 2440587.5, n = jd - 2451545.0;
    const L = 280.460 + 0.9856474 * n;
    const g = (357.528 + 0.9856003 * n) * D2R;
    const lam = (L + 1.915 * Math.sin(g) + 0.020 * Math.sin(2 * g)) * D2R;
    const eps = (23.439 - 0.0000004 * n) * D2R;
    const R = (1.00014 - 0.01671 * Math.cos(g) - 0.00014 * Math.cos(2 * g)) * 149597870.7;
    return { x: R * Math.cos(lam), y: R * Math.cos(eps) * Math.sin(lam), z: R * Math.sin(eps) * Math.sin(lam) };
  }

  // 'sun' | 'shadow' | 'penumbra'
  function illumination(r, t) {
    const s = sunEci(t);
    const sx = s.x - r.x, sy = s.y - r.y, sz = s.z - r.z;
    const ds = Math.hypot(sx, sy, sz), dr = Math.hypot(r.x, r.y, r.z);
    const cos = (-(r.x * sx + r.y * sy + r.z * sz)) / (dr * ds);
    const th = Math.acos(Math.max(-1, Math.min(1, cos)));
    const aE = Math.asin(RE / dr), aS = Math.asin(R_SUN / ds);
    if (th >= aE + aS) return 'sun';
    if (th <= aE - aS) return 'shadow';
    return 'penumbra';
  }

  function state(t) {
    const { rec, tle } = satrecFor(t);
    const d = new Date(t);
    const pv = sat.propagate(rec, d);
    if (!pv || !pv.position) return null;
    const gmst = sat.gstime(d);
    const gd = sat.eciToGeodetic(pv.position, gmst);
    const v = pv.velocity;
    return {
      t, tle, eci: pv.position, gmst,
      lat: gd.latitude * R2D, lon: sat.degreesLong(gd.longitude), alt: gd.height,
      speed: Math.hypot(v.x, v.y, v.z),
      light: illumination(pv.position, t),
    };
  }

  function subSolar(t) {
    const s = sunEci(t), gmst = sat.gstime(new Date(t));
    const R = Math.hypot(s.x, s.y, s.z);
    let lon = (Math.atan2(s.y, s.x) - gmst) * R2D;
    lon = ((lon + 540) % 360) - 180;
    return { lat: Math.asin(s.z / R) * R2D, lon };
  }

  function look(st, v) {
    const obs = { longitude: v.lon * D2R, latitude: v.lat * D2R, height: 0.02 };
    const ecf = sat.eciToEcf(st.eci, st.gmst);
    const la = sat.ecfToLookAngles(obs, ecf);
    return { el: la.elevation * R2D, az: (la.azimuth * R2D + 360) % 360, range: la.rangeSat };
  }

  // Scan passes above 0° over [t0, t0+hours], 10 s grid (same grid as couverture_sol_agent.py).
  function passes(v, t0, hours = 30, minMax = 10) {
    const out = []; let cur = null; const step = 10000;
    for (let t = t0; t <= t0 + hours * 3600000; t += step) {
      if (t > MISSION_END) break;
      const st = state(t); if (!st) continue;
      const lk = look(st, v);
      if (lk.el > 0) {
        if (!cur) cur = { aos: t, maxEl: -90, tMax: t, track: [], aosAz: lk.az };
        if (lk.el > cur.maxEl) { cur.maxEl = lk.el; cur.tMax = t; cur.altAtMax = st.alt; cur.rangeAtMax = lk.range; cur.lightAtMax = st.light; }
        cur.track.push({ t, el: lk.el, az: lk.az }); cur.losAz = lk.az;
      } else if (cur) {
        cur.los = t; if (cur.maxEl >= minMax) out.push(cur); cur = null;
      }
    }
    return out;
  }

  // Fixed turnstile-over-reflector gain vs elevation [S], report section 19.
  const FIXED_GAIN = [[0, -6], [5, -3], [10, -1], [20, 1], [30, 2.5], [45, 3.5], [90, 4]];
  function fixedGain(el) {
    for (let i = 1; i < FIXED_GAIN.length; i++) {
      const [e1, g1] = FIXED_GAIN[i - 1], [e2, g2] = FIXED_GAIN[i];
      if (el <= e2) return g1 + (g2 - g1) * (Math.max(el, e1) - e1) / (e2 - e1);
    }
    return 4;
  }
  function slantRange(el, h) {
    const e = el * D2R;
    return Math.sqrt((RE + h) ** 2 - (RE * Math.cos(e)) ** 2) - RE * Math.sin(e);
  }
  const LINK = { f: 401.8, rb: 2400, eirp: -1, lpol: 3, latm: 0.5, tRes: 410, tCity: 950, threshold: 12, margin: 3 };
  function linkBudget(el, h, ant = 'fixed', env = 'res') {
    const d = slantRange(Math.max(el, 0), h);
    const fspl = 20 * Math.log10(d) + 20 * Math.log10(LINK.f) + 32.44;
    const gr = ant === 'fixed' ? fixedGain(el) : 11;
    const c = LINK.eirp - fspl - LINK.lpol - LINK.latm + gr;
    const tsys = env === 'res' ? LINK.tRes : LINK.tCity;
    const n0 = -228.6 + 10 * Math.log10(tsys);
    const cn0 = c - n0;
    const ebn0 = cn0 - 10 * Math.log10(LINK.rb);
    return { d, fspl, gr, c, tsys, n0, cn0, ebn0, need: LINK.threshold + LINK.margin, margin: ebn0 - LINK.threshold - LINK.margin };
  }

  // Minutes spent in shadow since entering it (0 if sunlit).
  function shadowMinutes(t) {
    const st = state(t); if (!st || st.light === 'sun') return 0;
    let k = t;
    while (k > t - 45 * 60000) { k -= 20000; const s = state(k); if (s && s.light === 'sun') break; }
    return (t - k) / 60000;
  }
  // Empirical battery model fitted in SunuGround report section 8 (277 beacons).
  function battery(t) {
    const st = state(t); if (!st) return null;
    if (st.light === 'sun') return { v: 4.02, i: 396, light: 'sun', tShadow: 0 };
    const m = shadowMinutes(t);
    return { v: Math.max(3.84, 3.97 - 0.0035 * m), i: 0, light: st.light, tShadow: m };
  }

  function lightTimeline(t0, minutes = 100, stepS = 30) {
    const out = [];
    for (let t = t0; t <= t0 + minutes * 60000; t += stepS * 1000) { const s = state(t); out.push({ t, light: s ? s.light : 'sun' }); }
    return out;
  }

  // Footprint half-angle (deg of great circle) for a minimum elevation.
  function footprint(h, minEl = 10) {
    const e = minEl * D2R;
    return (Math.acos(RE * Math.cos(e) / (RE + h)) - e) * R2D;
  }

  function cardinal(az) {
    return ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'][Math.round(az / 45) % 8];
  }

  window.GLOrbit = { VILLAGES, MISSION_START, MISSION_END, state, subSolar, look, passes, linkBudget, slantRange, fixedGain, battery, lightTimeline, footprint, cardinal, satrecFor, LINK };
})();
