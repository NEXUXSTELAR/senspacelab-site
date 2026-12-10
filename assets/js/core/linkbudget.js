/* SenSpaceLab — line-by-line radio link budget of the mission studio (window.GLLink). Pure, no DOM, no random numbers.
 * Classic <script> (needs GLPhysics and GLRadio loaded first) and CommonJS (tests/unit/linkbudget.test.js).
 *
 * Formulas (Wertz, Everett, Puschell, "Space Mission Engineering: The New SMAD", 2011, communications chapter;
 * same chain as physics.linkBudget, which it reproduces exactly with the GaindéSat-1A hypotheses):
 *   EIRP = P_tx + G_tx - L_tx (dBW) ; L_fs = 20 log d(km) + 20 log f(MHz) + 32.44 (physics.fspl) ;
 *   G/T = G_rx - 10 log T_sys ; C/N0 = EIRP - L_fs - L_atm - L_pol - L_point + G/T - k (k = -228.6 dBW/K/Hz) ;
 *   Eb/N0 = C/N0 - 10 log Rb ; margin = Eb/N0 - required Eb/N0 - system margin.
 * Geometry: spherical Earth, circular orbit (physics.slantRange). A pass of maximum elevation e_max is a great-circle
 * arc seen from the station, Earth rotation ignored (radiolink.js conventions).
 * Domain: line-of-sight links from about 100 MHz to a few GHz for LEO; atmospheric, polarisation and pointing losses are
 * inputs, not models (no rain, no ionospheric scintillation). Hypotheses (powers, gains, noise temperatures) live in the
 * mission file or in PRESETS, each with its origin.
 */
(function (root, factory) {
  const node = typeof module === 'object' && module.exports;
  const api = node ? factory(require('./physics.js'), require('./radiolink.js')) : factory(root.GLPhysics, root.GLRadio);
  if (node) module.exports = api;
  else root.GLLink = api;
})(typeof self !== 'undefined' ? self : this, function (P, R) {
  'use strict';
  const L = P.LINK;
  const db = x => 10 * Math.log10(x);

  // Presets. uhf1A: GaindéSat-1A downlink hypotheses of the SunuGround study §19 (physics.LINK), station antenna fixed
  // (elevation-dependent gain of physics.fixedAntennaGain) or Yagi, noise of a quiet site or of a city.
  // uplinkFleuve: FLEUVE uplink of R4b §3.7, every value a hypothesis written there (250 mW, 0 dBi, 600 K, 300 bit/s).
  const PRESETS = Object.freeze({
    uhf1A: Object.freeze({ label: 'GaindéSat-1A, descente UHF (hypothèses SunuGround § 19)', dir: 'down', fMHz: L.f, eirpDbw: L.eirp, rb: L.rb,
      latmDb: L.latm, lpolDb: L.lpol, lpointDb: 0, rxAnt: 'fixed', env: 'city', yagiGainDbi: L.yagiGain, tQuietK: L.tQuiet, tCityK: L.tCity,
      reqEbN0Db: L.threshold, sysMarginDb: L.margin, src: 'sunuground-19' }),
    uplinkFleuve: Object.freeze({ label: 'FLEUVE, montée station vers satellite (hypothèses R4b § 3.7)', dir: 'up', fMHz: 401.8, txW: 0.25, txGainDbi: 0,
      txLossDb: 0, rxGainDbi: 0, tsysK: 600, rb: 300, latmDb: 0.5, lpolDb: 3, lpointDb: 0, reqEbN0Db: L.threshold, sysMarginDb: L.margin, src: 'H' }),
  });

  /** EIRP (dBW) of params: eirpDbw if given, else 10 log P_tx + G_tx - L_tx. */
  function eirpOf(p) {
    if (p.eirpDbw != null) return p.eirpDbw;
    if (p.eirpW != null) return db(p.eirpW);
    return db(p.txW) + (p.txGainDbi || 0) - (p.txLossDb || 0);
  }
  /** Receive gain (dBi) at elevation el: number, or 'fixed' (physics.fixedAntennaGain), or 'yagi'. */
  function rxGainOf(p, el) {
    if (p.rxGainDbi != null) return p.rxGainDbi;
    if (p.rxAnt === 'yagi') return p.yagiGainDbi != null ? p.yagiGainDbi : L.yagiGain;
    return P.fixedAntennaGain(el);
  }
  function tsysOf(p) {
    if (p.tsysK != null) return p.tsysK;
    return p.env === 'quiet' ? (p.tQuietK || L.tQuiet) : (p.tCityK || L.tCity);
  }

  /**
   * Link budget at elevation elDeg for a circular orbit of altitude hKm.
   * params: { fMHz, eirpDbw | eirpW | (txW, txGainDbi, txLossDb), rxGainDbi | rxAnt ('fixed'|'yagi'), tsysK | env,
   *           gtDbK?, latmDb, lpolDb, lpointDb, rb, reqEbN0Db, sysMarginDb }.
   * Returns { lines: [{ id, line, value, unit, src }], eirpDbw, dKm, fsplDb, gtDbK, cn0, ebn0, need, margin, verdict }.
   */
  function budget(params, elDeg, hKm) {
    const p = params || {}, el = Math.max(elDeg, 0);
    const eirp = eirpOf(p);
    const d = P.slantRange(el, hKm), lfs = P.fspl(d, p.fMHz);
    const latm = p.latmDb || 0, lpol = p.lpolDb || 0, lpt = p.lpointDb || 0;
    const gr = rxGainOf(p, elDeg), tsys = tsysOf(p);
    const gt = p.gtDbK != null ? p.gtDbK : gr - db(tsys);
    const cn0 = eirp - lfs - lpol - latm - lpt + gt - P.C.BOLTZMANN_DBW;
    const ebn0 = cn0 - db(p.rb);
    const req = p.reqEbN0Db || 0, sys = p.sysMarginDb || 0, need = req + sys;
    const margin = ebn0 - need;
    const verdict = margin >= 0 ? 'clear' : ebn0 >= req ? 'marginal' : 'lost';
    const lines = [];
    const add = (id, line, value, unit, src) => lines.push({ id, line, value, unit, src: src || p.src || 'H' });
    if (p.eirpDbw == null && p.eirpW == null) {
      add('ptx', 'Puissance d’émission', db(p.txW), 'dBW');
      add('gtx', 'Gain de l’antenne d’émission', p.txGainDbi || 0, 'dBi');
      add('ltx', 'Pertes de câble à l’émission', -(p.txLossDb || 0), 'dB');
    }
    add('eirp', 'PIRE', eirp, 'dBW');
    add('d', 'Distance satellite – station', d, 'km', 'C');
    add('lfs', 'Pertes en espace libre', -lfs, 'dB', 'C');
    add('latm', 'Pertes atmosphériques', -latm, 'dB');
    add('lpol', 'Pertes de polarisation', -lpol, 'dB');
    add('lpoint', 'Pertes de pointage', -lpt, 'dB');
    if (p.gtDbK == null) {
      add('grx', 'Gain de l’antenne de réception', gr, 'dBi');
      add('tsys', 'Température de bruit du système', db(tsys), 'dBK');
    }
    add('gt', 'G/T', gt, 'dB/K', p.gtDbK == null ? 'C' : undefined);
    add('k', 'Constante de Boltzmann', -P.C.BOLTZMANN_DBW, 'dBW/K/Hz', 'CODATA');
    add('cn0', 'C/N0', cn0, 'dBHz', 'C');
    add('rb', 'Débit', -db(p.rb), 'dBHz');
    add('ebn0', 'Eb/N0 reçu', ebn0, 'dB', 'C');
    add('req', 'Eb/N0 requis', -req, 'dB');
    add('sys', 'Marge système', -sys, 'dB');
    add('margin', 'Marge', margin, 'dB', 'C');
    return { lines, eirpDbw: eirp, dKm: d, fsplDb: lfs, grDbi: gr, tsysK: tsys, gtDbK: gt, cn0, ebn0, need, margin, verdict };
  }

  /** Margin (dB) from 0 to 90° of elevation, every stepDeg. */
  function marginCurve(params, hKm, stepDeg) {
    const s = stepDeg || 1, out = [];
    for (let e = 0; e <= 90 + 1e-9; e += s) out.push({ el: e, margin: budget(params, e, hKm).margin });
    return out;
  }
  /** Lowest elevation (deg) where the margin is >= 0 (bisection, as physics.minElevationForLink), 0 if always, null if never. */
  function minElevation(params, hKm) {
    const m = e => budget(params, e, hKm).margin;
    if (m(90) < 0) return null;
    if (m(0) >= 0) return 0;
    let lo = 0, hi = 90;
    for (let k = 0; k < 50; k++) { const mid = (lo + hi) / 2; if (m(mid) >= 0) hi = mid; else lo = mid; }
    return hi;
  }

  /** Elevation (deg) during a pass of maximum elevation maxElDeg, t seconds after the closest approach.
   * Spherical right triangle: cos(lambda) = cos(lambda_min) cos(omega t), omega = v / r; Earth rotation ignored. */
  function passElevation(maxElDeg, hKm, tS) {
    const lmin = R.centralAngleDeg(maxElDeg, hKm) * Math.PI / 180;
    const w = P.circularSpeed(hKm) / (P.C.R_EARTH + hKm);
    const lam = Math.acos(Math.cos(lmin) * Math.cos(w * tS)) * 180 / Math.PI;
    return R.elevationFromCentralAngle(lam, hKm);
  }
  /**
   * Bytes received during one pass: integral of Rb over the time where elevation >= minElDeg and margin >= 0.
   * pass: { maxElDeg, minElDeg = 0 } (great-circle pass) or { samples: [{ t, el }] } (times in s, in order).
   * Returns { bytes, seconds (useful time), durationS (time above minEl) }.
   */
  function volumePerPass(params, pass, hKm, dtS) {
    const dt = dtS || 1, rb = params.rb;
    let useful = 0, above = 0;
    if (pass.samples) {
      const s = pass.samples;
      for (let i = 1; i < s.length; i++) {
        const span = s[i].t - s[i - 1].t, el = (s[i].el + s[i - 1].el) / 2;
        if (el < (pass.minElDeg || 0)) continue;
        above += span;
        if (budget(params, el, hKm).margin >= 0) useful += span;
      }
    } else {
      const minEl = pass.minElDeg || 0;
      if (pass.maxElDeg < minEl) return { bytes: 0, seconds: 0, durationS: 0 };
      const lmin = R.centralAngleDeg(pass.maxElDeg, hKm) * Math.PI / 180, ledge = R.centralAngleDeg(minEl, hKm) * Math.PI / 180;
      const w = P.circularSpeed(hKm) / (P.C.R_EARTH + hKm);
      const half = Math.acos(Math.min(1, Math.cos(ledge) / Math.cos(lmin))) / w;
      const n = Math.max(1, Math.ceil(2 * half / dt)), step = 2 * half / n;
      for (let i = 0; i < n; i++) {
        const t = -half + (i + 0.5) * step;
        above += step;
        if (budget(params, passElevation(pass.maxElDeg, hKm, t), hKm).margin >= 0) useful += step;
      }
    }
    return { bytes: useful * rb / 8, seconds: useful, durationS: above };
  }
  /** Bytes per day for passes [{ maxEl | maxElDeg }] (e.g. mission.simulatePasses(...).passes) over `days` days. */
  function volumePerDay(params, passes, hKm, days, minElDeg) {
    let b = 0;
    for (const ps of passes || []) b += volumePerPass(params, { maxElDeg: ps.maxElDeg != null ? ps.maxElDeg : ps.maxEl, minElDeg: minElDeg || 0 }, hKm).bytes;
    return b / (days || 1);
  }
  /** Bytes for a contact time (minutes) at bit rate rb: the simple product used by the Atelier. */
  function bytesFor(minutes, rb) { return minutes * 60 * rb / 8; }

  return { PRESETS, budget, marginCurve, minElevation, passElevation, volumePerPass, volumePerDay, bytesFor, eirpOf };
});
