/* SenSpaceLab — computations behind the hands-on experiments of L'Établi (etabli.html, experience.html).
 * Every number the pages compare with a student's measure comes from here (tests: tests/unit/etabli.test.js).
 * Classic <script> after js/core/physics.js (browser), or CommonJS (Node tests). No DOM.
 *
 * Units: metres, seconds, degrees unless stated.
 */
(function (root, factory) {
  const P = (typeof module === 'object' && module.exports) ? require('./physics.js') : root.GLPhysics;
  const api = factory(P);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GLEtabli = api;
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  const D2R = Math.PI / 180, R2D = 180 / Math.PI;
  const G = P.C.G0;                       // m/s^2
  const ISS_KM = 400, MOON_KM = 384400;   // NASA facts (sources shown on the pages)

  /* ------------------------------------------------ ballon: the Earth as a football */
  /** Scale model from the ball circumference (cm, measured with a string). */
  function ballScale(circCm) {
    const dCm = circCm / Math.PI, k = (dCm / 2) / P.C.R_EARTH_MEAN; // cm per km
    return { dCm, issMm: ISS_KM * k * 10, geoCm: P.geoAltitude() * k, moonM: MOON_KM * k / 100 };
  }

  /* ------------------------------------------------ gnomon: the Sun at noon */
  /** Day of year (1..366) of a JS Date, in UTC. */
  function dayOfYear(date) {
    return Math.floor((Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()) - Date.UTC(date.getUTCFullYear(), 0, 1)) / 864e5) + 1;
  }
  const isLeap = y => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
  /* NOAA "General solar position calculations" (Spencer 1971 series), noon of the given day. */
  function gamma(date) { const y = date.getUTCFullYear(); return 2 * Math.PI / (isLeap(y) ? 366 : 365) * (dayOfYear(date) - 1); }
  /** Solar declination at noon (deg). */
  function declination(date) {
    const g = gamma(date);
    return R2D * (0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g)
      + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g));
  }
  /** Equation of time (minutes). */
  function equationOfTime(date) {
    const g = gamma(date);
    return 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
  }
  /** Solar noon in UTC minutes after midnight (Senegal clocks are on UTC). lon: east positive. */
  function solarNoonUTC(lonDeg, date) { return 720 - 4 * lonDeg - equationOfTime(date); }
  /** Latitude from the shortest (noon) shadow, Eratosthenes' way.
   * stick and shadow in the same unit; dir: 'nord' if the shadow points north (Sun to the south), 'sud' otherwise. */
  function latitudeFromShadow(stick, shadow, dir, date) {
    const elev = Math.atan2(stick, shadow) * R2D, z = 90 - elev, dec = declination(date);
    return { elev, z, dec, lat: dir === 'sud' ? dec - z : dec + z };
  }
  /** Expected noon shadow for a latitude: length (same unit as stick) and direction. */
  function noonShadow(latDeg, date, stick) {
    const z = latDeg - declination(date);
    return { z, elev: 90 - Math.abs(z), length: stick * Math.tan(Math.abs(z) * D2R), dir: Math.abs(z) < 0.05 ? 'aucune' : z > 0 ? 'nord' : 'sud' };
  }
  /** Days of a year when the noon Sun is at the zenith (declination crosses the latitude). [] outside the tropics. */
  function zenithDates(latDeg, year) {
    const out = [];
    const day = n => new Date(Date.UTC(year, 0, n));
    const len = isLeap(year) ? 366 : 365;
    for (let n = 1; n < len; n++) {
      const a = declination(day(n)) - latDeg, b = declination(day(n + 1)) - latDeg;
      if (a === 0 || a * b < 0) out.push(Math.abs(a) <= Math.abs(b) ? day(n) : day(n + 1));
    }
    return out;
  }

  /* ------------------------------------------------ falling things (bouteille, feuille) */
  /** Fall time without air from height h (m). */
  function fallTime(hM) { return Math.sqrt(2 * hM / G); }

  /* ------------------------------------------------ ecrou: speed on a circle */
  /** Speed (m/s) of a nut whirled on a string of radius r (m), `turns` turns in `seconds`. */
  function circleSpeed(rM, turns, seconds) { return 2 * Math.PI * rM * turns / seconds; }

  /* ------------------------------------------------ ficelle: longer string, slower turns */
  /** From two strings (lengths L1, L2) and turns counted in `seconds`: periods and exponent k in T ∝ L^k.
   * Same hand pull (same tension, same ball): k = 0.5. Satellites (gravity in 1/r²): k = 1.5 (Kepler III). */
  function periodExponent(L1, n1, L2, n2, seconds = 10) {
    const T1 = seconds / n1, T2 = seconds / n2;
    return { T1, T2, k: Math.log(T2 / T1) / Math.log(L2 / L1), slower: (L2 - L1) * (T2 - T1) > 0 };
  }
  const K_SAME_PULL = 0.5, K_KEPLER = 1.5;

  /* ------------------------------------------------ cellule: the satellite's night */
  /** Fraction of a circle of radius r spent in the cylindrical shadow of a ball of radius R (same unit). */
  function shadowFraction(R, r) { return r <= R ? 1 : Math.asin(R / r) / Math.PI; }

  /* ------------------------------------------------ fusee-eau */
  /** Height reached from total flight time, ignoring air: h = g t² / 8 (m). */
  function apogeeFromFlight(tS) { return G * tS * tS / 8; }
  /** psi to bar (1 psi = 6894.757 Pa). */
  function psiToBar(psi) { return psi * 6894.757 / 1e5; }

  /* ------------------------------------------------ radio-alu */
  /** Wavelength (m) of a frequency in MHz. */
  function wavelength(fMHz) { return P.C.C_LIGHT * 1000 / (fMHz * 1e6); }

  /* ------------------------------------------------ lampe-binaire */
  /** Text to bits, 8 per byte (UTF-8: an accented letter takes 2 bytes). */
  function textToBits(text) {
    const bytes = [];
    for (const ch of String(text)) {
      const c = ch.codePointAt(0);
      if (c < 0x80) bytes.push(c);
      else if (c < 0x800) bytes.push(0xC0 | (c >> 6), 0x80 | (c & 63));
      else if (c < 0x10000) bytes.push(0xE0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
      else bytes.push(0xF0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    }
    return bytes.map(b => b.toString(2).padStart(8, '0'));
  }
  /** Bit rate (bit/s) and time to send `bytes` at that rate. */
  function bitRate(bits, seconds) { return bits / seconds; }
  function sendTime(bytes, rate) { return bytes * 8 / rate; }

  /* ------------------------------------------------ ficelles: trilateration in the yard */
  /** Stakes A (0,0), B (L,0), C (0,L) (right angle at A). Distances in metres. */
  function yardPosition(L, dA, dB, dC) {
    const anchors = [{ x: 0, y: 0, d: dA }, { x: L, y: 0, d: dB }, { x: 0, y: L, d: dC }];
    return P.trilaterate(anchors, { x: L / 3, y: L / 3 });
  }

  /* ------------------------------------------------ parabole: pointing at the geostationary belt */
  const RATIO = () => P.C.R_EARTH / (P.C.R_EARTH + P.geoAltitude());
  /** Elevation and azimuth (deg, from north, clockwise) of a geostationary satellite at longitude satLon
   * seen from (lat, lon). East longitudes positive. Spherical Earth. */
  function geoLook(lat, lon, satLon) {
    const p = lat * D2R, d = (satLon - lon) * D2R, k = RATIO();
    const cg = Math.cos(p) * Math.cos(d), sg = Math.sqrt(1 - cg * cg);
    const el = Math.atan2(cg - k, sg) * R2D;
    let az = Math.atan2(Math.sin(d), -Math.sin(p) * Math.cos(d)) * R2D;
    if (az < 0) az += 360;
    return { el, az };
  }
  /** Inverse: the satellite longitudes (east and west) seen at elevation el from (lat, lon). [] if none. */
  function geoLongitudesForElevation(lat, lon, el) {
    const e = el * D2R, k = RATIO();
    const g = Math.acos(k * Math.cos(e)) - e;          // central angle site - sub-satellite point
    const c = Math.cos(g) / Math.cos(lat * D2R);
    if (c > 1 || c < -1) return [];
    const d = Math.acos(c) * R2D;
    const norm = x => ((x + 540) % 360) - 180;
    return [norm(lon - d), norm(lon + d)];
  }

  return {
    ballScale, ISS_KM, MOON_KM,
    dayOfYear, declination, equationOfTime, solarNoonUTC, latitudeFromShadow, noonShadow, zenithDates,
    fallTime, circleSpeed, periodExponent, K_SAME_PULL, K_KEPLER, shadowFraction,
    apogeeFromFlight, psiToBar, wavelength, textToBits, bitRate, sendTime, yardPosition,
    geoLook, geoLongitudesForElevation,
  };
});
