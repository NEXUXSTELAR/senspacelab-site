/* SenSpaceLab v7 — orbit geometry engine (GLOrbitGeo, lot B). Pure: no DOM, no unseeded randomness.
 * Classic <script> (window.GLOrbitGeo; needs GLPhysics and GLMission loaded first) and CommonJS (tests/unit/orbitgeo.test.js).
 *
 * What it computes, and on what it rests:
 *  - orbit facts at an altitude (period, revolutions per day, speed, sun-synchronous inclination, longest shadow,
 *    visibility radius and slant range at a minimum elevation): physics.js and mission.js, gathered in one call;
 *  - the Sun seen from the Earth (apparent longitude, right ascension, declination, equation of time): the NOAA
 *    Solar Calculator algorithm from J. Meeus, "Astronomical Algorithms" (1998), the same as sky.js;
 *  - sidereal time (Meeus 1998, eq. 12.4), so a circular orbit given in the inertial frame can be placed over a
 *    rotating spherical Earth at a real date;
 *  - beta angle between the orbit plane and the Sun (dot product of the orbit normal and the Sun direction,
 *    Vallado, "Fundamentals of Astrodynamics and Applications"), local time of the ascending node, beta over a year
 *    with the J2 drift of the node (mission.nodalRate), shadow length (physics.eclipseFraction);
 *  - access of an orbit to targets and ground stations (passes, minutes, longest and mean wait), with an optional
 *    "Sun high enough over the target" condition for cameras; visibility circle; swath from an off-nadir angle;
 *  - Walker delta pattern t/p/f (J. G. Walker, 1984) and repeat ground tracks (J2 secular rates, circular orbit).
 * Domain (written on methode.html?m=orbitgeo): circular orbit, spherical Earth, J2 only (no drag, no other harmonics),
 * cylindrical Earth shadow (no penumbra), apparent Sun to about 0.01°.
 * Units: km, s, deg; dates in ms since 1970 UTC.
 */
(function (root, factory) {
  const node = typeof module === 'object' && module.exports;
  const P = node ? require('./physics.js') : root.GLPhysics;
  const M = node ? require('./mission.js') : root.GLMission;
  const api = factory(P, M);
  if (node) module.exports = api;
  else root.GLOrbitGeo = api;
})(typeof self !== 'undefined' ? self : this, function (P, M) {
  'use strict';
  const D2R = Math.PI / 180, R2D = 180 / Math.PI;
  const { MU_EARTH: MU, R_EARTH: RE } = P.C;
  const DAY_MS = 86400000;
  const J2 = M.J2, OMEGA_E = M.OMEGA_E;
  const wrap360 = x => ((x % 360) + 360) % 360;
  const wrap180 = x => { const y = wrap360(x); return y > 180 ? y - 360 : y; };
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

  /* ---------------------------------------------------------- facts at one altitude */
  /** Everything a palette or a sheet needs at hKm (circular orbit). minEl: visibility threshold (deg, default 10). */
  function facts(hKm, minEl = 10) {
    const T = P.period(hKm), sso = M.ssoInclination(hKm);
    return {
      hKm, periodMin: T / 60, revsPerDay: P.revsPerDay(hKm), speedKms: P.circularSpeed(hKm),
      ssoIncDeg: isFinite(sso) ? sso : null, eclipseMinBeta0: eclipseMinutes(hKm, 0), noShadowBetaDeg: noShadowBeta(hKm),
      visibilityRadiusKm: P.footprintRadiusKm(hKm, minEl), slantRangeKm: P.slantRange(minEl, hKm), minEl,
      trackShiftKm: M.trackShiftKm(hKm),
    };
  }
  /** Minutes in the Earth's cylindrical shadow per orbit, for a beta angle (deg). */
  function eclipseMinutes(hKm, betaDeg) { return P.eclipseFraction(hKm, betaDeg) * P.period(hKm) / 60; }
  /** Beta angle (deg) above which a circular orbit at hKm never enters the shadow: asin(R / (R + h)). */
  function noShadowBeta(hKm) { return Math.asin(RE / (RE + hKm)) * R2D; }

  /* ---------------------------------------------------------- the Sun (NOAA / Meeus, as sky.js) */
  const julian = tMs => tMs / DAY_MS + 2440587.5;
  /** Apparent Sun at a date: { lambda (ecliptic longitude), eps (obliquity), ra, dec, eot (minutes), vec (unit, inertial) }. */
  function sun(tMs) {
    const T = (julian(tMs) - 2451545) / 36525;
    const L0 = wrap360(280.46646 + T * (36000.76983 + T * 0.0003032));
    const Ma = 357.52911 + T * (35999.05029 - 0.0001537 * T);
    const e = 0.016708634 - T * (0.000042037 + 0.0000001267 * T);
    const C = Math.sin(Ma * D2R) * (1.914602 - T * (0.004817 + 0.000014 * T)) + Math.sin(2 * Ma * D2R) * (0.019993 - 0.000101 * T) + Math.sin(3 * Ma * D2R) * 0.000289;
    const om = 125.04 - 1934.136 * T;
    const lambda = wrap360(L0 + C - 0.00569 - 0.00478 * Math.sin(om * D2R));
    const eps0 = 23 + (26 + (21.448 - T * (46.815 + T * (0.00059 - T * 0.001813))) / 60) / 60;
    const eps = eps0 + 0.00256 * Math.cos(om * D2R);
    const sl = Math.sin(lambda * D2R), cl = Math.cos(lambda * D2R), se = Math.sin(eps * D2R), ce = Math.cos(eps * D2R);
    const dec = Math.asin(se * sl) * R2D;
    const ra = wrap360(Math.atan2(ce * sl, cl) * R2D);
    const yy = Math.tan(eps / 2 * D2R) ** 2;
    const eot = 4 * R2D * (yy * Math.sin(2 * L0 * D2R) - 2 * e * Math.sin(Ma * D2R) + 4 * e * yy * Math.sin(Ma * D2R) * Math.cos(2 * L0 * D2R)
      - 0.5 * yy * yy * Math.sin(4 * L0 * D2R) - 1.25 * e * e * Math.sin(2 * Ma * D2R));
    return { lambda, eps, ra, dec, eot, vec: [cl, ce * sl, se * sl] };
  }
  /** Greenwich mean sidereal time (deg), Meeus 1998 eq. 12.4. */
  function gmst(tMs) {
    const d = julian(tMs) - 2451545, T = d / 36525;
    return wrap360(280.46061837 + 360.98564736629 * d + T * T * (0.000387933 - T / 38710000));
  }
  /** Local apparent solar time (hours, 0-24) at a longitude (deg, east > 0). */
  function localSolarTime(lonDeg, tMs) {
    const utcH = (((tMs % DAY_MS) + DAY_MS) % DAY_MS) / 3600000;
    return (((utcH + lonDeg / 15 + sun(tMs).eot / 60) % 24) + 24) % 24;
  }

  /* ---------------------------------------------------------- orbit plane and the Sun */
  /** Beta angle (deg): angle between the orbit plane and the Sun direction, asin(n . s) with the orbit normal
   * n = (sin i sin Ω, -sin i cos Ω, cos i). Equal to Vallado's form cos Γ sin Ω sin i - sin Γ cos ε cos Ω sin i + sin Γ sin ε cos i. */
  function betaAngle(raanDeg, incDeg, tMs) {
    const s = sun(tMs).vec, O = raanDeg * D2R, i = incDeg * D2R;
    const n = [Math.sin(i) * Math.sin(O), -Math.sin(i) * Math.cos(O), Math.cos(i)];
    return Math.asin(clamp(n[0] * s[0] + n[1] * s[1] + n[2] * s[2], -1, 1)) * R2D;
  }
  /** Right ascension of the node (deg) giving a local time of the ascending node (hours): Ω = α_Sun + 15° (LTAN - 12). */
  function raanForLtan(ltanH, tMs) { return wrap360(sun(tMs).ra + 15 * (ltanH - 12)); }
  /** Local time of the ascending node (hours, 0-24) of a node at raanDeg. */
  function ltanFromRaan(raanDeg, tMs) { return (((12 + wrap180(raanDeg - sun(tMs).ra) / 15) % 24) + 24) % 24; }
  /** Inclination of an orbit description: { incDeg } or { sso: true } (sun-synchronous). */
  function incOf(orbit) { return orbit.sso || orbit.incDeg == null ? M.ssoInclination(orbit.hKm) : orbit.incDeg; }
  /** Default local time of the ascending node of a sun-synchronous orbit when the file gives none (hours, hypothesis H):
   * 10:30, the usual morning orbit of Earth-observation satellites (descending node at 22:30 is its mirror). */
  const DEFAULT_SSO_LTAN_H = 10.5;
  /** Node of an orbit description at its epoch: raanDeg, or ltanH (local time), or 0.
   * opts.defaultLtan (v7): a sun-synchronous orbit ({ sso: true } or incDeg null) without raanDeg nor ltanH takes
   * DEFAULT_SSO_LTAN_H instead of 0. Without the option the behaviour is unchanged. */
  function raanOf(orbit, opts) {
    if (orbit.raanDeg != null) return orbit.raanDeg;
    if (orbit.ltanH != null) return raanForLtan(orbit.ltanH, orbit.epochMs || 0);
    if (opts && opts.defaultLtan && (orbit.sso || orbit.incDeg == null)) return raanForLtan(DEFAULT_SSO_LTAN_H, orbit.epochMs || 0);
    return 0;
  }
  /** Local time of the ascending node (hours) of an orbit description: ltanH, or from raanDeg at epochMs, or (SSO) the default. */
  function ltanOf(orbit) {
    if (orbit.ltanH != null) return orbit.ltanH;
    if (orbit.raanDeg != null) return ltanFromRaan(orbit.raanDeg, orbit.epochMs || 0);
    return orbit.sso || orbit.incDeg == null ? DEFAULT_SSO_LTAN_H : null;
  }
  /** Beta angle day by day: Ω(t) = Ω0 + dΩ/dt (J2) t. orbit: { hKm, incDeg | sso, raanDeg | ltanH, epochMs }. */
  function betaSeries(orbit, t0Ms, days = 365, stepDays = 1) {
    const inc = incOf(orbit), dO = M.nodalRate(orbit.hKm, inc) * R2D; // deg/s
    const ep = orbit.epochMs == null ? t0Ms : orbit.epochMs, O0 = raanOf(Object.assign({}, orbit, { epochMs: ep }));
    const out = [];
    for (let d = 0; d <= days + 1e-9; d += stepDays) {
      const t = t0Ms + d * DAY_MS, b = betaAngle(O0 + dO * (t - ep) / 1000, inc, t);
      out.push({ day: d, tMs: t, betaDeg: b, eclipseMin: eclipseMinutes(orbit.hKm, b) });
    }
    return out;
  }
  /** Extremes of beta over the series (min |beta| gives the longest shadow: worst case for energy). */
  function betaRange(series) {
    let lo = Infinity, hi = -Infinity, absMin = Infinity, worst = null;
    for (const p of series) { lo = Math.min(lo, p.betaDeg); hi = Math.max(hi, p.betaDeg); if (Math.abs(p.betaDeg) < absMin) { absMin = Math.abs(p.betaDeg); worst = p; } }
    return { minDeg: lo, maxDeg: hi, absMinDeg: absMin, worst };
  }

  /* ---------------------------------------------------------- position at a date */
  /** Inertial and Earth-fixed position of a circular orbit at tMs.
   * orbit: { hKm, incDeg | sso, raanDeg | ltanH, epochMs, u0Deg }. Node drifts with J2; argument of latitude at the
   * Keplerian rate (as mission.simulatePasses). Returns { eci, ecef, lat, lon, altKm, raanDeg, uDeg }. */
  function stateAt(orbit, tMs) {
    const ep = orbit.epochMs || 0, inc = incOf(orbit), a = RE + orbit.hKm, n = Math.sqrt(MU / a ** 3);
    const dt = (tMs - ep) / 1000;
    const O = raanOf(orbit) * D2R + M.nodalRate(orbit.hKm, inc) * dt, u = (orbit.u0Deg || 0) * D2R + n * dt;
    const ci = Math.cos(inc * D2R), si = Math.sin(inc * D2R), cu = Math.cos(u), su = Math.sin(u), cO = Math.cos(O), sO = Math.sin(O);
    const eci = [a * (cO * cu - sO * su * ci), a * (sO * cu + cO * su * ci), a * su * si];
    const g = gmst(tMs) * D2R, cg = Math.cos(g), sg = Math.sin(g);
    const ecef = [cg * eci[0] + sg * eci[1], -sg * eci[0] + cg * eci[1], eci[2]];
    return { eci, ecef, lat: Math.asin(ecef[2] / a) * R2D, lon: Math.atan2(ecef[1], ecef[0]) * R2D, altKm: orbit.hKm, raanDeg: wrap360(O * R2D), uDeg: wrap360(u * R2D) };
  }
  /** Is a point (inertial km) lit by the Sun? Cylindrical shadow of radius R behind the Earth (no penumbra). */
  function sunlit(eci, sunVec) {
    const d = eci[0] * sunVec[0] + eci[1] * sunVec[1] + eci[2] * sunVec[2];
    if (d >= 0) return true;
    const px = eci[0] - d * sunVec[0], py = eci[1] - d * sunVec[1], pz = eci[2] - d * sunVec[2];
    return Math.hypot(px, py, pz) > RE;
  }
  /** Unit vector of the local vertical (Earth-fixed) of a point. */
  function upVec(lat, lon) { const p = lat * D2R, l = lon * D2R; return [Math.cos(p) * Math.cos(l), Math.cos(p) * Math.sin(l), Math.sin(p)]; }
  /** Elevation (deg) of an Earth-fixed position seen from a ground point. */
  function elevation(ecef, lat, lon) {
    const u = upVec(lat, lon), dx = ecef[0] - RE * u[0], dy = ecef[1] - RE * u[1], dz = ecef[2] - RE * u[2];
    return Math.asin(clamp((dx * u[0] + dy * u[1] + dz * u[2]) / Math.hypot(dx, dy, dz), -1, 1)) * R2D;
  }
  /** Elevation of the Sun (deg) over a ground point at a date. */
  function sunElevation(lat, lon, tMs) {
    const s = sun(tMs).vec, g = gmst(tMs) * D2R, cg = Math.cos(g), sg = Math.sin(g);
    const e = [cg * s[0] + sg * s[1], -sg * s[0] + cg * s[1], s[2]], u = upVec(lat, lon);
    return Math.asin(clamp(e[0] * u[0] + e[1] * u[1] + e[2] * u[2], -1, 1)) * R2D;
  }

  /* ---------------------------------------------------------- access to targets and stations */
  /**
   * Passes of an orbit over targets or stations, by time stepping.
   * { orbit, targets: [place id | { id, name, lat, lon, minEl }], minEl = 10 | swathKm (nadir swath: minEl from
   *   GLMission.elevationForSwath) | maxOffNadirDeg, sunElMinDeg (camera: the Sun must be this high over the target),
   *   t0Ms = orbit.epochMs, days = 4, stepS = 20 }
   * Returns { targets: [{ id, name, passes: [{ start, end, maxEl }] (s from t0), passesPerDay, minutesPerDay, maxGapH, meanGapH }],
   *           any: same stats when any target counts, minElDeg }.
   */
  function access(opts) {
    const o = Object.assign({ days: 4, stepS: 20 }, opts), orbit = o.orbit;
    let minEl = o.minEl == null ? M.MIN_EL_OBSTACLES : o.minEl;
    if (o.swathKm != null) minEl = M.elevationForSwath(orbit.hKm, o.swathKm);
    else if (o.maxOffNadirDeg != null) minEl = M.elevationForSwath(orbit.hKm, swathFromOffNadir(orbit.hKm, o.maxOffNadirDeg) || 0);
    const t0 = o.t0Ms == null ? (orbit.epochMs || 0) : o.t0Ms;
    const list = (o.targets || o.stations || []).map(t => { const p = typeof t === 'string' ? Object.assign({ id: t }, M.place(t)) : Object.assign({}, t); return p && p.lat != null ? p : null; }).filter(Boolean);
    const sinMin = list.map(t => Math.sin(Math.max(-90, t.minEl == null ? minEl : t.minEl) * D2R));
    const ups = list.map(t => upVec(t.lat, t.lon));
    const cur = list.map(() => null), passes = list.map(() => []);
    let anyCur = null; const anyPasses = [];
    const total = o.days * 86400;
    for (let s = 0; s <= total; s += o.stepS) {
      const t = t0 + s * 1000, st = stateAt(orbit, t);
      let anySeen = false;
      for (let k = 0; k < list.length; k++) {
        const u = ups[k], dx = st.ecef[0] - RE * u[0], dy = st.ecef[1] - RE * u[1], dz = st.ecef[2] - RE * u[2];
        const sinEl = (dx * u[0] + dy * u[1] + dz * u[2]) / Math.hypot(dx, dy, dz);
        let seen = sinEl >= sinMin[k];
        if (seen && o.sunElMinDeg != null) seen = sunElevation(list[k].lat, list[k].lon, t) >= o.sunElMinDeg;
        if (seen) { anySeen = true; if (!cur[k]) cur[k] = { start: s, end: s, maxEl: sinEl }; cur[k].end = s; cur[k].maxEl = Math.max(cur[k].maxEl, sinEl); }
        else if (cur[k]) { passes[k].push(close(cur[k], o.stepS)); cur[k] = null; }
      }
      if (anySeen) { if (!anyCur) anyCur = { start: s, end: s, maxEl: 0 }; anyCur.end = s; }
      else if (anyCur) { anyPasses.push({ start: anyCur.start, end: anyCur.end + o.stepS }); anyCur = null; }
    }
    for (let k = 0; k < list.length; k++) if (cur[k]) passes[k].push(close(cur[k], o.stepS));
    if (anyCur) anyPasses.push({ start: anyCur.start, end: anyCur.end + o.stepS });
    return {
      minElDeg: minEl, t0Ms: t0, days: o.days,
      targets: list.map((t, k) => Object.assign({ id: t.id || null, name: t.name || t.id || '' }, stats(passes[k], o.days), { passes: passes[k] })),
      any: Object.assign(stats(anyPasses, o.days), { passes: anyPasses }),
    };
  }
  function close(c, stepS) { return { start: c.start, end: c.end + stepS, maxEl: Math.asin(clamp(c.maxEl, -1, 1)) * R2D }; }
  function stats(ps, days) {
    const secs = ps.reduce((s, p) => s + p.end - p.start, 0), gaps = [];
    for (let i = 1; i < ps.length; i++) gaps.push(ps[i].start - ps[i - 1].end);
    return { passesPerDay: ps.length / days, minutesPerDay: secs / 60 / days,
      maxGapH: gaps.length ? Math.max(...gaps) / 3600 : days * 24, meanGapH: gaps.length ? gaps.reduce((a, b) => a + b, 0) / gaps.length / 3600 : days * 24 };
  }
  /** Passes over ground stations (each with its own minimum elevation): same as access(). */
  function stationPasses(opts) { return access(Object.assign({}, opts, { targets: opts.stations || opts.targets })); }
  /** Waits between contacts of a constellation: GLMission.constellationGaps (one engine, one test). */
  function constellationGaps(opts) { return M.constellationGaps(opts); }

  /* ---------------------------------------------------------- footprints */
  /** Ground circle (polygon of [lat, lon]) inside which a satellite at hKm is seen above minEl from the ground. */
  function visibilityCircle(latDeg, lonDeg, hKm, minEl = 10, n = 96) {
    const r = P.footprintDeg(hKm, minEl) * D2R, p1 = latDeg * D2R, l1 = lonDeg * D2R, out = [];
    for (let k = 0; k <= n; k++) {
      const az = 2 * Math.PI * k / n;
      const p2 = Math.asin(Math.sin(p1) * Math.cos(r) + Math.cos(p1) * Math.sin(r) * Math.cos(az));
      const l2 = l1 + Math.atan2(Math.sin(az) * Math.sin(r) * Math.cos(p1), Math.cos(r) - Math.sin(p1) * Math.sin(p2));
      out.push([p2 * R2D, wrap180(l2 * R2D)]);
    }
    return out;
  }
  /** Ground swath (km) of an instrument that can look offDeg away from nadir on each side (spherical Earth).
   * sin ρ = R / (R + h); cos ε = sin η / sin ρ; λ = 90° - η - ε; swath = 2 λ R. null beyond the horizon. */
  function swathFromOffNadir(hKm, offDeg) {
    const rho = Math.asin(RE / (RE + hKm)), eta = Math.abs(offDeg) * D2R;
    if (eta >= rho) return null;
    const eps = Math.acos(Math.sin(eta) / Math.sin(rho));
    return 2 * (Math.PI / 2 - eta - eps) * RE;
  }

  /* ---------------------------------------------------------- constellations and repeat tracks */
  /** Walker delta pattern t/p/f: p planes Ω_k = Ω0 + 360 k / p, s = t / p satellites per plane, u = 360 (j / s) + 360 f k / t. */
  function walker(t, p, f = 0, base = {}) {
    if (!(t > 0 && p > 0) || t % p) throw new Error('walker: t must be a multiple of p');
    const s = t / p, O0 = base.raanDeg || 0, out = [];
    for (let k = 0; k < p; k++) for (let j = 0; j < s; j++)
      out.push({ plane: k, slot: j, raanDeg: wrap360(O0 + 360 * k / p), uDeg: wrap360(360 * j / s + 360 * f * k / t), hKm: base.hKm, incDeg: base.incDeg });
    return out;
  }
  /** Nodal period (s) and nodal day (s) of a circular orbit with the J2 secular rates (Vallado). */
  function nodalTimes(hKm, incDeg) {
    const a = RE + hKm, n = Math.sqrt(MU / a ** 3), k = 0.75 * J2 * (RE / a) ** 2, c2 = Math.cos(incDeg * D2R) ** 2;
    const uDot = n * (1 + k * (5 * c2 - 1) + k * (3 * c2 - 1));      // dω/dt + dM/dt
    return { nodalPeriodS: 2 * Math.PI / uDot, nodalDayS: 2 * Math.PI / (OMEGA_E - M.nodalRate(hKm, incDeg)) };
  }
  /** Repeat ground tracks near hKm: for every cycle of 1 to maxDays nodal days, the closest whole number of revolutions
   * and the exact altitude that closes the track (bisection). incDeg null = sun-synchronous at each altitude. */
  function repeatTrack(hKm, incDeg = null, maxDays = 16) {
    const inc = h => (incDeg == null ? M.ssoInclination(h) : incDeg);
    const revsPerNodalDay = h => { const x = nodalTimes(h, inc(h)); return x.nodalDayS / x.nodalPeriodS; };
    const q = revsPerNodalDay(hKm), out = [];
    for (let d = 1; d <= maxDays; d++) {
      const k = Math.round(q * d), f = h => revsPerNodalDay(h) * d - k;
      let lo = 150, hi = 2000;
      if (f(lo) * f(hi) > 0) continue;
      for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; if (f(lo) * f(m) <= 0) hi = m; else lo = m; }
      out.push({ days: d, revs: k, altKm: (lo + hi) / 2, deltaKm: (lo + hi) / 2 - hKm });
    }
    return out;
  }

  return {
    facts, eclipseMinutes, noShadowBeta,
    julian, sun, gmst, localSolarTime,
    betaAngle, raanForLtan, ltanFromRaan, betaSeries, betaRange, incOf, raanOf, ltanOf, DEFAULT_SSO_LTAN_H,
    stateAt, sunlit, elevation, sunElevation, upVec,
    access, stationPasses, constellationGaps,
    visibilityCircle, swathFromOffNadir,
    walker, nodalTimes, repeatTrack,
  };
});
