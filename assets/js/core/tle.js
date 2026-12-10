/* SenSpaceLab — two-line element sets (TLE), Keplerian elements and the age of a TLE (pure, testable).
 * Lesson D1 « Éléments orbitaux, TLE et SGP4 » (lot cours-d1). No DOM.
 * UMD: window.GLTle in the browser, module.exports in Node (tests/unit/cours-d1.test.js).
 *
 *   FIELDS                               columns of line 1 and line 2 (CelesTrak, T.S. Kelso, « FAQ: Two-Line Element Set
 *                                         Format », Satellite Times 4-3, 1998: source kelso-tle)
 *   fieldAt(line, col)                   field under a 0-based column of line 1 or 2 (null between fields)
 *   parse(l1, l2)                        { norad, epoch, ndot, bstar, incl, raan, ecc, argp, ma, n, rev, a, hMean, hPerigee,
 *                                          hApogee, periodMin }
 *   checksum(line), checksumOk(line)     modulo-10 sum: digits count, « - » counts 1, everything else 0
 *   meanAltitude(n)                      mean altitude (km) from the mean motion n (rev/day), Kepler's third law
 *   element(tles, i, key)                one parsed field of tles[i] (tles = window.GL_TLES records { epoch, l1, l2 })
 *   indexAfterDays(tles, i, days)        index of the TLE whose epoch is the closest to epoch(i) + days
 *   epochGapDays(tles, i, j)             days between two epochs
 *   raanDriftDegPerDay(tles, i, days)    measured rotation of the orbit plane between TLE i and the TLE « days » later
 *   solveKepler(M, e)                    eccentric anomaly E (rad) from M (rad), Newton
 *   elementsToEci({ aKm, e, incDeg, raanDeg, argpDeg, maDeg })  two-body position { x, y, z, r, nuDeg } (km), no
 *                                         perturbation: the « osculating » picture of the six elements
 *   propagationErrorKm(tles, i, days, sat)  SGP4 (satellite.js) position of TLE i propagated to the epoch of the TLE
 *                                         « days » later, minus the position that later TLE gives at its own epoch (km).
 *                                         The later TLE is taken as the reference: it is not the truth, it is the next
 *                                         estimate published. Needs satellite.js (window.satellite or vendor in Node).
 *
 * Units: km, s, degrees, rev/day, ms since 1970 (UTC). Constants: WGS-84 (same values as physics.js).
 */
(function (root, factory) {
  let sat = null;
  if (typeof module === 'object' && module.exports) {
    try { sat = require('../../vendor/satellite.min.js'); } catch (e) { sat = null; }
    module.exports = factory(sat);
  } else root.GLTle = factory(null, root);
})(typeof self !== 'undefined' ? self : this, function (SAT, root) {
  'use strict';
  const MU = 398600.4418, RE = 6378.137, D2R = Math.PI / 180, R2D = 180 / Math.PI;
  const satLib = s => s || SAT || (root && root.satellite) || null;

  /* Columns (0-based start, end exclusive), as in the CelesTrak table (1-based, inclusive) minus one. */
  const FIELDS = Object.freeze([
    { line: 1, start: 0, end: 1, key: 'line', label: 'Numéro de ligne' },
    { line: 1, start: 2, end: 7, key: 'norad', label: 'Numéro de catalogue NORAD' },
    { line: 1, start: 7, end: 8, key: 'class', label: 'Classification (U : non classifié)' },
    { line: 1, start: 9, end: 17, key: 'cospar', label: 'Désignation internationale (année, lancement, pièce)' },
    { line: 1, start: 18, end: 32, key: 'epoch', label: 'Époque : année sur deux chiffres, puis jour de l’année et fraction de jour (UTC)' },
    { line: 1, start: 33, end: 43, key: 'ndot', label: 'Dérivée du mouvement moyen divisée par deux (tours par jour²)' },
    { line: 1, start: 44, end: 52, key: 'nddot', label: 'Dérivée seconde du mouvement moyen (inutilisée par SGP4)' },
    { line: 1, start: 53, end: 61, key: 'bstar', label: 'B*, terme de traînée de SGP4 (virgule et puissance de dix implicites)' },
    { line: 1, start: 62, end: 63, key: 'ephtype', label: 'Type d’éphéméride' },
    { line: 1, start: 64, end: 68, key: 'elnum', label: 'Numéro du jeu d’éléments' },
    { line: 1, start: 68, end: 69, key: 'check1', label: 'Somme de contrôle (modulo 10)' },
    { line: 2, start: 0, end: 1, key: 'line', label: 'Numéro de ligne' },
    { line: 2, start: 2, end: 7, key: 'norad', label: 'Numéro de catalogue NORAD' },
    { line: 2, start: 8, end: 16, key: 'incl', label: 'Inclinaison i (degrés)', unit: '°' },
    { line: 2, start: 17, end: 25, key: 'raan', label: 'Ascension droite du nœud ascendant Ω (degrés)', unit: '°' },
    { line: 2, start: 26, end: 33, key: 'ecc', label: 'Excentricité e (virgule implicite devant les chiffres)' },
    { line: 2, start: 34, end: 42, key: 'argp', label: 'Argument du périgée ω (degrés)', unit: '°' },
    { line: 2, start: 43, end: 51, key: 'ma', label: 'Anomalie moyenne M (degrés)', unit: '°' },
    { line: 2, start: 52, end: 63, key: 'n', label: 'Mouvement moyen n (tours par jour)' },
    { line: 2, start: 63, end: 68, key: 'rev', label: 'Nombre de tours à l’époque' },
    { line: 2, start: 68, end: 69, key: 'check2', label: 'Somme de contrôle (modulo 10)' },
  ]);
  function fieldAt(line, col) { return FIELDS.find(f => f.line === line && col >= f.start && col < f.end) || null; }

  /** "YYDDD.DDDDDDDD" -> ms since 1970 (UTC); years 57-99 are 19xx. */
  function tleEpoch(s) {
    const yy = +s.slice(0, 2), doy = +s.slice(2);
    return Date.UTC(yy < 57 ? 2000 + yy : 1900 + yy, 0, 1) + (doy - 1) * 86400000;
  }
  /** "14182-2" -> 0.14182e-2 (implied decimal point, signed exponent). */
  function expField(s) {
    const t = String(s).trim(); if (!t) return 0;
    const m = t.match(/^([+-]?)(\d+)([+-]\d)$/);
    if (!m) return +t;
    return (m[1] === '-' ? -1 : 1) * +('0.' + m[2]) * Math.pow(10, +m[3]);
  }
  function meanAltitude(n) {
    const w = n * 2 * Math.PI / 86400;
    return Math.cbrt(MU / (w * w)) - RE;
  }
  function parse(l1, l2) {
    const n = +l2.slice(52, 63);
    const w = n * 2 * Math.PI / 86400, a = Math.cbrt(MU / (w * w));
    const ecc = +('0.' + l2.slice(26, 33).trim());
    return {
      norad: +l1.slice(2, 7), epoch: tleEpoch(l1.slice(18, 32)), ndot: +l1.slice(33, 43), bstar: expField(l1.slice(53, 61)),
      incl: +l2.slice(8, 16), raan: +l2.slice(17, 25), ecc, argp: +l2.slice(34, 42), ma: +l2.slice(43, 51), n, rev: +l2.slice(63, 68),
      a, hMean: a - RE, hPerigee: a * (1 - ecc) - RE, hApogee: a * (1 + ecc) - RE, periodMin: 1440 / n,
    };
  }
  function checksum(line) {
    let s = 0;
    for (const ch of String(line).slice(0, 68)) { if (ch >= '0' && ch <= '9') s += +ch; else if (ch === '-') s += 1; }
    return s % 10;
  }
  function checksumOk(line) { return String(line).length >= 69 && checksum(line) === +line[68]; }

  const recOf = t => parse(t.l1, t.l2);
  function element(tles, i, key) {
    const t = tles && tles[i]; if (!t) return NaN;
    const p = recOf(t);
    return p[key];
  }
  function epochOf(tles, i) { return recOf(tles[i]).epoch; }
  function indexAfterDays(tles, i, days) {
    const target = epochOf(tles, i) + days * 86400000;
    let best = i, bd = Infinity;
    for (let k = i; k < tles.length; k++) { const d = Math.abs(epochOf(tles, k) - target); if (d < bd) { bd = d; best = k; } }
    return best;
  }
  function epochGapDays(tles, i, j) { return (epochOf(tles, j) - epochOf(tles, i)) / 86400000; }
  /** Plane rotation measured from two TLEs (deg/day): ΔΩ / Δt, Ω unwrapped across 360°. */
  function raanDriftDegPerDay(tles, i, days) {
    const j = indexAfterDays(tles, i, days);
    const a = recOf(tles[i]), b = recOf(tles[j]);
    let d = b.raan - a.raan; d = ((d % 360) + 540) % 360 - 180;
    return d / ((b.epoch - a.epoch) / 86400000);
  }

  /* ---------------------------------------------------------- two-body picture of the six elements */
  function solveKepler(M, e) {
    let E = e < 0.8 ? M : Math.PI;
    for (let k = 0; k < 50; k++) { const dE = (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E)); E -= dE; if (Math.abs(dE) < 1e-13) break; }
    return E;
  }
  function elementsToEci({ aKm, e = 0, incDeg = 0, raanDeg = 0, argpDeg = 0, maDeg = 0 }) {
    const M = ((maDeg % 360) + 360) % 360 * D2R, E = solveKepler(M, e);
    const nu = 2 * Math.atan2(Math.sqrt(1 + e) * Math.sin(E / 2), Math.sqrt(1 - e) * Math.cos(E / 2));
    const r = aKm * (1 - e * Math.cos(E));
    const xp = r * Math.cos(nu), yp = r * Math.sin(nu);
    const O = raanDeg * D2R, w = argpDeg * D2R, i = incDeg * D2R;
    const cO = Math.cos(O), sO = Math.sin(O), cw = Math.cos(w), sw = Math.sin(w), ci = Math.cos(i), si = Math.sin(i);
    return {
      x: (cO * cw - sO * sw * ci) * xp + (-cO * sw - sO * cw * ci) * yp,
      y: (sO * cw + cO * sw * ci) * xp + (-sO * sw + cO * cw * ci) * yp,
      z: (sw * si) * xp + (cw * si) * yp,
      r, nuDeg: ((nu * R2D) + 360) % 360,
    };
  }

  /* ---------------------------------------------------------- age of a TLE: SGP4 against the next published TLE */
  function propagationErrorKm(tles, i, days, sat) {
    const S = satLib(sat); if (!S || !tles || !tles[i]) return NaN;
    const j = indexAfterDays(tles, i, days);
    const when = new Date(epochOf(tles, j));
    const pos = k => { const rec = S.twoline2satrec(tles[k].l1, tles[k].l2); const pv = S.propagate(rec, when); return pv && pv.position && typeof pv.position === 'object' ? pv.position : null; };
    const a = pos(i), b = pos(j);
    if (!a || !b) return NaN;
    return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
  }

  return { MU, RE, FIELDS, fieldAt, tleEpoch, expField, parse, checksum, checksumOk, meanAltitude, element, indexAfterDays, epochGapDays, raanDriftDegPerDay, solveKepler, elementsToEci, propagationErrorKm };
});
