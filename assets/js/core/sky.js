/* SenSpaceLab — sky engine: the Sun at local solar noon (gnomon simulation, sims/gnomon.html).
 * No DOM. Classic <script> (window.GLSky, file:// friendly) and CommonJS for tests/unit/sky.test.js.
 *
 * Solar declination and equation of time: the algorithm of the NOAA Solar Calculator (NOAA Global Monitoring
 * Laboratory, https://gml.noaa.gov/grad/solcalc/calcdetails.html), from J. Meeus, "Astronomical Algorithms"
 * (1998), chap. 25 and 28. Declination good to about 0.01°, far below what a stick and chalk can measure.
 * Note: the shorter Spencer (1971) Fourier series (https://gml.noaa.gov/grad/solcalc/solareqns.PDF) was tried
 * first; it is off by up to 0.3° in August, i.e. one day on the zenith dates of Dakar, so it is not used.
 *
 * Angles in degrees unless stated. Latitude > 0 north. Longitude > 0 east. Day of year: 1 = 1 January.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GLSky = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const D2R = Math.PI / 180, R2D = 180 / Math.PI;
  /** Below this zenith angle the noon shadow of a stick is treated as gone (0.29°: 5 mm for a 1 m stick). */
  const NO_SHADOW_RATIO = 0.005;

  /* ---------------------------------------------------------- calendar */
  const isLeap = y => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
  const daysInYear = y => (isLeap(y) ? 366 : 365);
  const MONTH_DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  const monthLengths = y => MONTH_DAYS.map((d, i) => (i === 1 && isLeap(y) ? 29 : d));
  /** Day of year (1..365/366) of a calendar date (month 1..12). */
  function dayOfYear(year, month, day) {
    const m = monthLengths(year);
    let n = day;
    for (let i = 0; i < month - 1; i++) n += m[i];
    return n;
  }
  /** Calendar date { month: 1..12, day } of an integer day of year. */
  function dateFromDay(year, doy) {
    const m = monthLengths(year);
    let d = Math.round(doy), i = 0;
    while (i < 11 && d > m[i]) { d -= m[i]; i++; }
    return { month: i + 1, day: d };
  }

  /* ---------------------------------------------------------- the Sun (NOAA solar calculator, Meeus 1998) */
  const DEFAULT_YEAR = 2027;
  /** Julian day of a day of year (1 = 1 January) of a Gregorian year, at an hour UTC (default 12). */
  function julianDay(year, doy, hour) {
    const y = year - 1;
    const jan0 = 1721424.5 + 365 * y + Math.floor(y / 4) - Math.floor(y / 100) + Math.floor(y / 400); // 0 January, 0 h UTC
    return jan0 + doy + (hour == null ? 12 : hour) / 24;
  }
  /** Low-precision Sun at a Julian day: apparent declination (degrees) and equation of time (minutes). */
  function sun(jd) {
    const T = (jd - 2451545) / 36525;
    const L0 = ((280.46646 + T * (36000.76983 + T * 0.0003032)) % 360 + 360) % 360; // geometric mean longitude
    const M = 357.52911 + T * (35999.05029 - 0.0001537 * T);                          // mean anomaly
    const e = 0.016708634 - T * (0.000042037 + 0.0000001267 * T);                     // eccentricity of the orbit
    const C = Math.sin(M * D2R) * (1.914602 - T * (0.004817 + 0.000014 * T)) + Math.sin(2 * M * D2R) * (0.019993 - 0.000101 * T) + Math.sin(3 * M * D2R) * 0.000289;
    const omega = 125.04 - 1934.136 * T;
    const lambda = L0 + C - 0.00569 - 0.00478 * Math.sin(omega * D2R);               // apparent longitude
    const eps0 = 23 + (26 + (21.448 - T * (46.815 + T * (0.00059 - T * 0.001813))) / 60) / 60;
    const eps = eps0 + 0.00256 * Math.cos(omega * D2R);                              // corrected obliquity
    const decl = Math.asin(Math.sin(eps * D2R) * Math.sin(lambda * D2R)) * R2D;
    const yy = Math.tan(eps / 2 * D2R) ** 2;
    const eot = 4 * R2D * (yy * Math.sin(2 * L0 * D2R) - 2 * e * Math.sin(M * D2R) + 4 * e * yy * Math.sin(M * D2R) * Math.cos(2 * L0 * D2R)
      - 0.5 * yy * yy * Math.sin(4 * L0 * D2R) - 1.25 * e * e * Math.sin(2 * M * D2R));
    return { decl, eot, obliquity: eps };
  }
  /** Solar declination (degrees) on a day of year of a year (default 2027) at an hour UTC (default 12). */
  function declination(doy, hour, year) { return sun(julianDay(year || DEFAULT_YEAR, doy, hour)).decl; }
  /** Equation of time (minutes): true solar time minus mean solar time. */
  function equationOfTime(doy, hour, year) { return sun(julianDay(year || DEFAULT_YEAR, doy, hour)).eot; }
  /** Time of local solar noon, in minutes after 0 h UTC, for a longitude (degrees, east > 0). */
  function solarNoonUTC(lonDeg, doy, year) {
    let t = 720 - 4 * lonDeg - equationOfTime(doy, 12, year);
    t = 720 - 4 * lonDeg - equationOfTime(doy, t / 60, year); // one refinement with the real hour
    return t;
  }

  /* ---------------------------------------------------------- noon geometry */
  /** Elevation of the Sun above the horizon at local solar noon (degrees, negative = below the horizon). */
  function noonElevation(latDeg, declDeg) { return 90 - Math.abs(latDeg - declDeg); }
  /** Where the noon Sun stands: 'S' (south of the zenith), 'N' (north of it) or 'Z' (at the zenith). */
  function sunSide(latDeg, declDeg) { return declDeg > latDeg ? 'N' : declDeg < latDeg ? 'S' : 'Z'; }

  /**
   * Noon shadow of a vertical stick of height h (any length unit).
   * Returns { elevation, zenithAngle, length, signed (> 0 toward north), direction: 'N' | 'S' | 'none', night }.
   * The shadow points away from the Sun. direction 'none' when length < NO_SHADOW_RATIO * h.
   */
  function noonShadow(h, latDeg, declDeg) {
    const elevation = noonElevation(latDeg, declDeg), zenithAngle = 90 - elevation;
    if (elevation <= 0) return { elevation, zenithAngle, length: Infinity, signed: NaN, direction: 'none', night: true };
    const length = h * Math.tan(zenithAngle * D2R);
    const side = sunSide(latDeg, declDeg);
    const signed = side === 'S' ? length : side === 'N' ? -length : 0;
    const direction = length < NO_SHADOW_RATIO * h ? 'none' : (signed > 0 ? 'N' : 'S');
    return { elevation, zenithAngle, length, signed, direction, night: false };
  }

  /**
   * Days when the noon Sun is at the zenith of a latitude (declination = latitude).
   * Between the tropics: two days per year (one if the latitude touches the extreme declination); else [].
   * Each item: { doy (fractional, root of the declination), day (integer day of year with the smallest
   * |declination - latitude| at noon), month, date }.
   */
  function zenithDays(latDeg, year) {
    const y = year || DEFAULT_YEAR, n = daysInYear(y);
    const f = d => declination(d, 12, y) - latDeg;
    const out = [];
    for (let d = 1; d < n; d++) {
      const a = f(d), b = f(d + 1);
      if (a === 0 || a * b < 0) {
        let lo = d, hi = d + 1;
        for (let k = 0; k < 50; k++) { const m = (lo + hi) / 2; if (f(lo) * f(m) <= 0) hi = m; else lo = m; }
        const root = (lo + hi) / 2;
        const day = Math.abs(a) <= Math.abs(b) ? d : d + 1;
        const dt = dateFromDay(y, day);
        out.push({ doy: root, day, month: dt.month, date: dt.day });
      }
    }
    return out;
  }

  /**
   * Eratosthenes: latitude (degrees) from a noon shadow measured on a known date.
   * h, L: stick height and shadow length (same unit). dir: 'N' if the shadow points north, 'S' if south.
   */
  function latitudeFromShadow(h, L, dir, declDeg) {
    const z = Math.atan2(L, h) * R2D; // zenith angle of the Sun
    return dir === 'S' ? declDeg - z : declDeg + z;
  }

  return {
    D2R, R2D, NO_SHADOW_RATIO,
    isLeap, daysInYear, dayOfYear, dateFromDay,
    DEFAULT_YEAR, julianDay, sun, declination, equationOfTime, solarNoonUTC,
    noonElevation, sunSide, noonShadow, zenithDays, latitudeFromShadow,
  };
});
